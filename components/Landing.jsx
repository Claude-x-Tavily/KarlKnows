"use client";
// Landing page for first-time visitors: explains Karl Knows before asking for anything.
import dynamic from "next/dynamic";
import { CAMS } from "@/lib/cams";
const City3D = dynamic(() => import("@/components/City3D"), { ssr: false });

const PREPARE = ["Flood and weather risk for your block", "A go-bag plan built around your household", "Shelters, sandbags and help on a map", "Rumor check against official sources"];
const ACT = ["Live alerts from NWS, SF and the news", "Power outages near you", "Check on Mom and the people you love", "Aid you qualify for, and how to apply"];

export default function Landing({ onGuest, onSignIn, onDemo }) {
  const head = "Karl knows San Francisco.";
  return (
    <div className="landing panel">
      <section className="home land-hero">
        <div className="home-text">
          <h1 className="headline">{head.split(" ").map((w, i) => <span key={i} style={{ animationDelay: `${120 + i * 90}ms` }}>{w} </span>)}</h1>
          <p className="lede">Karl is your disaster sidekick for SF. He reads live sources so you know your risk before the flood, quake or outage, and he tells you where to get real help after.</p>
          <div className="land-cta">
            <button className="go" onClick={onGuest}>Get started</button>
            <button className="ghost" onClick={onDemo}>Try the demo</button>
            <button className="linkish" onClick={onSignIn}>Sign in</button>
          </div>
          <p className="src land-note">No account needed. Karl asks for your neighborhood only after you start.</p>
        </div>
        <City3D status="advisory" hotspots={CAMS.map((c) => ({ lat: c.lat, lng: c.lng, name: c.name }))} />
      </section>
      <section className="land-modes">
        <div className="land-mode">
          <h2>Prepare</h2>
          <p className="muted">Before it hits</p>
          <ul>{PREPARE.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
        <div className="land-mode act">
          <h2>Act</h2>
          <p className="muted">During and after</p>
          <ul>{ACT.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      </section>
      <p className="land-sources">Every answer cites its source: National Weather Service, SF72, SF Public Works, PG&amp;E, Caltrans cameras and local news, read live with Claude and Tavily.</p>
      <div className="land-cta center"><button className="go" onClick={onGuest}>Get started</button></div>
    </div>
  );
}
