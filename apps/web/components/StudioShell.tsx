import type {ReactNode} from "react";
import { Notifications } from "./Notifications";
import type { getNotifications } from "@project/domain";
import {SidebarToggle} from "./SidebarToggle";
import {ThemeSwitcher} from "./ThemeSwitcher";
import {StudioNav} from "./StudioNav";
import {LogoutButton} from "./LogoutButton";
export function StudioShell({name,professor,overview,assignments,feedback,grades,courses,notifications}:{
  notifications: Awaited<ReturnType<typeof getNotifications>>; name:string; professor:boolean; overview:ReactNode; assignments:ReactNode; feedback:ReactNode; grades:ReactNode; courses:ReactNode;
}) {
  return <main className="studio-shell"><a className="skip-content" href="#workspace-content">Skip to workspace</a><aside className="studio-sidebar">
    <div className="sidebar-head"><a href="#overview" className="brand" aria-label="CodeLens"><span aria-hidden="true">⌘</span> CodeLens</a><SidebarToggle/></div>
    <StudioNav professor={professor}/>
    <div className="studio-account"><span className="studio-avatar" title={name}>{name.charAt(0)}</span><div className="account-name"><strong>{name}</strong><small>{professor?"Instructor":"Student"}</small></div><ThemeSwitcher/><LogoutButton/></div>
  </aside><div className="workspace-content" id="workspace-content" tabIndex={-1}>
    <div className="desk-bar"><span>Workspace <b>/</b> <span className="section-name"/></span><div className="desk-controls"><Notifications {...notifications}/></div></div>
    <section data-page="overview" aria-label="Overview">{overview}</section>
    <section data-page="assignments" aria-label="Assignments"><h1 className="desk-title">Assignments</h1>{assignments}</section>
    {!professor && <section data-page="feedback" aria-label="Feedback"><h1 className="desk-title">Feedback</h1>{feedback}</section>}
    <section data-page="grades" aria-label="Grades"><h1 className="desk-title">Grades</h1>{grades}</section>
    <section data-page="courses" aria-label="Courses"><h1 className="desk-title">Courses</h1>{courses}</section>
  </div></main>;
}
