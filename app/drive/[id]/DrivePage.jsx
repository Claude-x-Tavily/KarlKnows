"use client";
import { DriveView } from "@/components/Drives";
import Logo from "@/components/Logo";
export default function DrivePage({ id, encoded }) {
  return (
    <>
      <header className="topbar"><a className="brand" href="/"><Logo size={34} /><span className="wordmark">Karl Knows</span></a><span /><a className="tab" href="/">Open the app</a></header>
      <div className="wrap" style={{ paddingTop: 24 }}><DriveView id={id} encoded={encoded} /></div>
    </>
  );
}
