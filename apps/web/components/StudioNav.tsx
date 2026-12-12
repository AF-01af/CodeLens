"use client";
import {useEffect,useState} from "react";

const sections = {
  overview: ["Overview","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"],
  assignments: ["Assignments","M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h5"],
  feedback: ["Feedback","M3 4h18v13H9l-5 4v-4H3z M7 9h10 M7 13h6"],
  grades: ["Grades","M4 20V10 M10 20V4 M16 20v-7 M2 20h20"],
  courses: ["Courses","m2 9 10-5 10 5-10 5z M6 12v5l6 3 6-3v-5"],
} as const;
type Section = keyof typeof sections;
export function StudioNav({professor}:{professor:boolean}) {
  const [active,setActive]=useState<Section>("overview");
  useEffect(()=>{
    function sync(){
      const hash=location.hash.slice(1);
      if (hash === "workspace-content") return;
      const next=Object.hasOwn(sections,hash) ? hash as Section : new URLSearchParams(location.search).has("assignment") ? "assignments" : "overview";
      const section = next === "feedback" && professor ? "overview" : next;
      setActive(section);
      document.title = sections[section][0] + " | CodeLens";
    }
    sync(); window.addEventListener("hashchange",sync);window.addEventListener("popstate",sync);
    return ()=>{window.removeEventListener("hashchange",sync);window.removeEventListener("popstate",sync)};
  },[professor]);
  return <nav aria-label="Workspace sections" className="studio-nav">{(Object.keys(sections) as Section[]).filter(key=>key!=="feedback"||!professor).map(key=><a href={"#"+key} key={key} data-section={key} aria-label={sections[key][0]} title={sections[key][0]} aria-current={active===key?"page":undefined}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round"><path d={sections[key][1]}/></svg><span>{sections[key][0]}</span></a>)}</nav>;
}
