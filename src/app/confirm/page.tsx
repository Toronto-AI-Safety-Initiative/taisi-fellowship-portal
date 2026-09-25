import TaisiMark from "@/components/TaisiMark";
import ConfirmForm from "./ConfirmForm";

export const metadata = { title: "Confirm your spot | TAISI Fellowship" };

// The public confirmation form: no account needed. Answers go to the
// Confirmation Form table in Airtable.
export default function Confirm() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[680px] items-center gap-3 px-4 py-3 sm:px-6">
          <TaisiMark detail="compact" className="h-7 w-7 shrink-0" />
          <span className="text-[16px] font-semibold">TAISI Fellowship</span>
        </div>
      </header>
      <main className="mx-auto max-w-[680px] px-4 pt-8 pb-28 sm:px-6">
        <h1 className="text-[26px] font-semibold">Confirm your spot</h1>
        <ConfirmForm />
      </main>
    </>
  );
}
