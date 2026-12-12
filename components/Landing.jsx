"use client";
// Landing page for first-time visitors: explains Karl Knows before asking for anything.
import dynamic from "next/dynamic";
import { CAMS } from "@/lib/cams";
const City3D = dynamic(() => import("@/components/City3D"), { ssr: false });

const HEAD = "Karl knows San Francisco.";

export default function Landing({ onGuest, onSignIn, onDemo }) {
  return (
    <div className="landing panel">
      <section className="land-hero">
        <div>
          <h1 className="land-title">{HEAD}</h1>
          <p className="land-lede">Know your risk before the flood, quake or outage, and find real help after.</p>
          <button type="button" className="btn primary land-start" onClick={onGuest}>Get started</button>
          <div className="cluster">
            <button type="button" className="linkish" onClick={onDemo}>Try the demo</button>
            <button type="button" className="linkish" onClick={onSignIn}>Sign in</button>
          </div>
          <p className="muted">No account needed.</p>
        </div>
        <City3D status="advisory" hotspots={CAMS.map((c) => ({ lat: c.lat, lng: c.lng, name: c.name }))} />
      </section>
      <section className="land-modes">
        <div>
          <h2>Prepare</h2>
          <p>Your flood risk, a go-bag plan, shelters and rumor checks.</p>
        </div>
        <div>
          <h2>Act</h2>
          <p>Live alerts, power outages, your people and aid after damage.</p>
        </div>
      </section>
      <p className="muted">Research links to its sources, including the National Weather Service, SF72, SF Public Works, PG&amp;E, Caltrans cameras and local news.</p>
    </div>
  );
}
