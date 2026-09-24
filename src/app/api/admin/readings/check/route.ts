import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { NextResponse } from "next/server";
import * as z from "zod/v4";
import { fail, int, withViewer } from "@/lib/api";
import { getContent } from "@/lib/data";
import { pageInfo, type PageInfo } from "@/lib/metadata";

// The admin's "Check with AI" button: Claude reads each draft reading's page
// and suggests a corrected title and reading time where the current ones
// look wrong. Suggestions only; nothing changes until the admin applies one.
// Runs only when the button is pressed, since each check costs tokens.

export const maxDuration = 120;

const Suggestions = z.object({
  suggestions: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      time: z.string(),
      reason: z.string(),
    }),
  ),
});

const INSTRUCTIONS = `You check the reading list for a fellowship week. For each reading you get its current title and reading time, and what was fetched from its page: the page's own title, a word count and the opening text.

Suggest a change only where the current title or time is wrong or clearly worse:
- Title: the piece's real title, as its author gave it, with the author or publication in parentheses when known, e.g. "The Bitter Lesson (Rich Sutton)". Keep a current title that is already right, even if you would word it differently.
- Time: reading time at about 230 words per minute for text, or the running time for a video, written like "15 min", "1 hr 10 min", or a range like "35-40 min". Round to the nearest 5 minutes above 10 minutes. Keep a current time that is within about 20% of your estimate.
- If a page couldn't be fetched (no page title, no words), leave that reading alone.

Return only the readings you would change. For each, give its id, the full corrected title and time (repeat the current value for whichever you're not changing), and a few words on why.`;

export const POST = withViewer(
  async (_viewer, body) => {
    if (!process.env.ANTHROPIC_API_KEY) return fail(503, "The AI check isn't set up yet: the site needs an ANTHROPIC_API_KEY.");
    const number = int(body.week, 0, 6);
    if (number === null) return fail(400, "Unknown week.");
    const readings = (await getContent()).readings.filter((r) => r.week === number && r.url).slice(0, 40);
    if (!readings.length) return fail(400, "This week has no readings with links to check.");

    const pages: PageInfo[] = [];
    for (let i = 0; i < readings.length; i += 5) pages.push(...(await Promise.all(readings.slice(i, i + 5).map((r) => pageInfo(r.url)))));
    const items = readings.map((r, i) => ({
      id: r.id,
      current_title: r.title,
      current_time: r.time,
      url: r.url,
      page_title: pages[i].title,
      word_count: pages[i].words,
      estimated_time: pages[i].time,
      opening_text: pages[i].excerpt.slice(0, 1200),
    }));

    const client = new Anthropic();
    let response;
    try {
      response = await client.beta.messages.parse({
        model: "claude-opus-5",
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(Suggestions) },
        system: INSTRUCTIONS,
        messages: [{ role: "user", content: JSON.stringify(items, null, 1) }],
      });
    } catch (err) {
      console.error(err);
      if (err instanceof Anthropic.APIError && /credit balance/i.test(err.message)) {
        return fail(402, "The Anthropic account is out of credits. Add some at console.anthropic.com under Plans & Billing.");
      }
      if (err instanceof Anthropic.AuthenticationError) return fail(502, "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY in Vercel.");
      if (err instanceof Anthropic.RateLimitError) return fail(429, "The AI check is busy. Try again in a minute.");
      return fail(502, "The AI check couldn't run. Try again in a minute.");
    }
    if (response.stop_reason === "refusal" || !response.parsed_output) {
      return fail(502, "The AI check didn't return suggestions this time. Try again.");
    }

    const byId = new Map(readings.map((r) => [r.id, r]));
    const suggestions = response.parsed_output.suggestions
      .filter((s) => byId.has(s.id))
      .map((s) => ({ ...s, currentTitle: byId.get(s.id)!.title, currentTime: byId.get(s.id)!.time }))
      .filter((s) => s.title.trim() !== s.currentTitle || s.time.trim() !== s.currentTime);
    return NextResponse.json({ suggestions });
  },
  { role: "admin" },
);
