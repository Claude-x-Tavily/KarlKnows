"use client";
import { useState } from "react";
import { Icon } from "@/components/ui";

// A menu row that expands in place: how answers are made, what gets sent, and credits.
export default function HowKarlWorks() {
  const [open, setOpen] = useState(false);
  return (
    <div className="how">
      <button type="button" className="rowlink" aria-expanded={open} aria-controls="how-body" onClick={() => setOpen(!open)}>
        <Icon name="info" size={24} />
        <span><b>How Karl works</b><small>Sources, privacy and credits</small></span>
        <Icon name="chevron" className={"icon how-chev" + (open ? " open" : "")} />
      </button>
      {open && (
        <div id="how-body" className="how-body">
          <p><b>Karl finds it.</b> He searches live news and official San Francisco pages.</p>
          <p><b>Karl checks it.</b> He compares sources and dates, then says if a claim is confirmed, false, outdated or unverified.</p>
          <p><b>You act on it.</b> You get next steps with links to the sources. Tips and checklists are general advice.</p>
          <p><b>What is sent.</b> What you type, including addresses and household needs, goes to Karl&apos;s online services so he can look it up and answer.</p>
          <p className="muted">Built with Claude (AI) and Tavily (web search).</p>
        </div>
      )}
    </div>
  );
}
