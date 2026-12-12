"use client";
import { DriveView } from "@/components/Drives";
import Logo from "@/components/Logo";
export default function DrivePage({ id, encoded }) {
  return (
    <>
      <header className="topbar"><a className="brand" href="/"><Logo size={34} /><span className="wordmark">Karl Knows</span></a><span /><a className="btn" href="/">Open the app</a></header>
      <main className="wrap drive-page"><DriveView id={id} encoded={encoded} /></main>
    </>
  );
}
