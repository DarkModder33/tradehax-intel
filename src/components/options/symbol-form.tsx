"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { normalizeOptionSymbol } from "@/lib/options/symbol-selection";

interface Props { symbol: string; onSubmit: (symbol: string) => void }
export function SymbolForm(props: Props) {
  return <SymbolInput key={props.symbol} {...props} />;
}
function SymbolInput({ symbol, onSubmit }: Props) {
  const [draft, setDraft] = useState(symbol);
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const next = normalizeOptionSymbol(draft);
        if (!next) return;
        onSubmit(next);
      }}
    >
      <label className="sr-only" htmlFor="chain-symbol">
        Symbol
      </label>
      <input
        id="chain-symbol"
        required
        pattern="_?[A-Za-z][A-Za-z0-9.]{0,9}"
        title="Enter a ticker or index root"
        value={draft}
        onChange={(event) => setDraft(event.target.value.toUpperCase())}
        className="h-8 w-28 rounded-md border border-border bg-card px-2 font-mono text-sm uppercase"
      />
      <Button type="submit" size="sm" variant="outline">
        Load chain
      </Button>
    </form>
  );
}
