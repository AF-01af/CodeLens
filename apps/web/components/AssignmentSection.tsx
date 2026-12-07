"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ComponentProps } from "react";
import type { AssignmentBrowser } from "./AssignmentBrowser";

const Browser = dynamic(() => import("./AssignmentBrowser").then(module => module.AssignmentBrowser), {
  loading: () => <p className="panel" role="status">Opening assignments…</p>,
});

export function AssignmentSection(props: ComponentProps<typeof AssignmentBrowser>) {
  // Load the editor on the first assignment visit, then keep unsaved work mounted.
  const [visited, setVisited] = useState(false);
  useEffect(() => {
    function checkLocation() {
      if (location.hash === "#assignments" || (!location.hash && new URLSearchParams(location.search).has("assignment"))) {
        setVisited(true);
      }
    }
    checkLocation();
    window.addEventListener("hashchange", checkLocation);
    window.addEventListener("popstate", checkLocation);
    return () => {
      window.removeEventListener("hashchange", checkLocation);
      window.removeEventListener("popstate", checkLocation);
    };
  }, []);
  return visited ? <Browser {...props}/> : null;
}
