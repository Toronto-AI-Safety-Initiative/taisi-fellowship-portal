import { NextResponse } from "next/server";
import { fail, readJson, text } from "@/lib/api";
import { tooMany } from "@/lib/auth";
import { getViewer } from "@/lib/data";

// "Report a problem" opens a GitHub issue straight away. It works signed out
// too, since not being able to sign in is one of the problems worth hearing
// about. Needs GITHUB_TOKEN (fine-grained, Issues: read and write on the one
// repo) and GITHUB_REPO ("owner/name").
export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    const message = text(body?.message, 5000).trim();
    if (!message) return fail(400, "Describe what went wrong.");

    const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
    if (tooMany(`report:${ip}`, 5, 10 * 60e3)) return fail(429, "Thanks, we've had a few from you already. Try again in a few minutes.");

    const repo = process.env.GITHUB_REPO;
    const token = process.env.GITHUB_TOKEN;
    if (!repo || !token) {
      console.error("Problem report not sent: GITHUB_REPO or GITHUB_TOKEN is not set.\n" + message);
      return fail(503, "Reporting isn't set up yet. Email julian@taisi.ca instead.");
    }

    const viewer = await getViewer().catch(() => null);
    const who = viewer ? `${viewer.person.name} (${viewer.account.role}, ${viewer.account.email})` : "Not signed in";
    const page = text(body?.page, 500);
    const firstLine = message.split("\n")[0];
    const title = firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;

    const res = await fetch(`https://api.github.com/repos/${repo}/issues`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: `Portal report: ${title}`,
        body: [
          message,
          "",
          "---",
          `**From:** ${who}`,
          `**Page:** ${page || "unknown"}`,
          `**Browser:** ${request.headers.get("user-agent") || "unknown"}`,
          `**Sent:** ${new Date().toISOString()}`,
        ].join("\n"),
      }),
    });
    if (!res.ok) {
      console.error("GitHub issue failed", res.status, await res.text());
      return fail(502, "That didn't go through. Email julian@taisi.ca instead.");
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return fail(500, "That didn't go through. Email julian@taisi.ca instead.");
  }
}
