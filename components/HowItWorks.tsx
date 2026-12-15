import { Separator } from "@/components/ui/separator";

const STEPS = [
  {
    number: "01",
    title: "Connect",
    body: "A passkey-backed smart account, not a seed phrase. Transaction fees are sponsored — you never need to hold XLM just to borrow against an asset you already hold.",
  },
  {
    number: "02",
    title: "Verify",
    body: "Before a borrow goes through, the guard reads two independent oracles live and shows you the spread and staleness, plainly, as a trust signal.",
  },
  {
    number: "03",
    title: "Borrow",
    body: "Only when the sources agree. The contract itself refuses the borrow if they don't — enforced where a modified frontend can't bypass it.",
  },
];

export function HowItWorks() {
  return (
    <section className="border-b border-border bg-surface">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <span className="font-data text-xs uppercase tracking-widest text-muted-foreground">
          How the guard works
        </span>
        <div className="mt-6 grid gap-0 sm:grid-cols-3">
          {STEPS.map((step, i) => (
            <div key={step.number} className="flex gap-4 sm:flex-col sm:gap-3">
              <div className="flex flex-col items-start sm:flex-row sm:items-center sm:gap-3">
                <span className="font-data text-sm text-muted-foreground">{step.number}</span>
                {i < STEPS.length - 1 && (
                  <Separator className="hidden h-px flex-1 sm:block" />
                )}
              </div>
              <div className="flex flex-col gap-1 pr-6">
                <h3 className="font-display text-2xl uppercase leading-none tracking-wide">
                  {step.title}
                </h3>
                <p className="font-body text-sm leading-6 text-muted-foreground">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
