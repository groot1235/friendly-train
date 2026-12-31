"use client";

import { BorderBeam } from "border-beam";
import { ChevronRight } from "lucide-react";

export function DemoAnnouncement() {
  return (
    <BorderBeam className="announcement-beam" size="line" theme="dark" colorVariant="colorful" strength={0.7}>
      <a className="announcement" href="#demo">
        Explore a sample campaign <span>Try the demo</span><ChevronRight size={13}/>
      </a>
    </BorderBeam>
  );
}
