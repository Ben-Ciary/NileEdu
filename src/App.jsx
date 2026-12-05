import { useEffect, useState } from "react";
import { syncBackendUser, syncBackendAcademicData } from "./data/nileeduStore";
import {
  getCurrentBackendUser,
  logoutFromBackend,
} from "./services/authApi";

import Login from "./pages/Login";
import StudentDashboard from "./pages/StudentDashboard";
import CoursesAssignments from "./pages/CoursesAssignments";
import LecturerDashboard from "./pages/LecturerDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import Grades from "./pages/Grades";
import Announcements from "./pages/Announcements";
import Settings from "./pages/Settings";

import "./App.css";

const studentPages = [
  "Student Dashboard",
  "Courses & Assignments",
  "Grades",
  "Announcements",
  "Settings",
];

const lecturerPages = [
  "Lecturer Dashboard",
  "Grades",
  "Announcements",
  "Settings",
];

const adminPages = ["Administrator Dashboard", "Settings"];

function getDashboard(role) {
  if (role === "Lecturer") return "Lecturer Dashboard";
  if (role === "Administrator") return "Administrator Dashboard";
  return "Student Dashboard";
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentPage, setCurrentPage] = useState("Student Dashboard");
  const [isRestoringSession, setIsRestoringSession] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      const backendUser = await getCurrentBackendUser();

      if (cancelled) return;

      if (backendUser) {
        const localUser = syncBackendUser(backendUser);

        if (localUser) {
          await syncBackendAcademicData();
          setCurrentUser(localUser);
          setCurrentPage(getDashboard(localUser.role));
          sessionStorage.setItem(
            "nileedu_current_user",
            JSON.stringify(localUser),
          );
        }
      } else {
        sessionStorage.removeItem("nileedu_current_user");
      }

      setIsRestoringSession(false);
    }

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleLogin(user) {
    setCurrentUser(user);
    sessionStorage.setItem("nileedu_current_user", JSON.stringify(user));
    setCurrentPage(getDashboard(user.role));
    syncBackendAcademicData();
  }

  function handleUserUpdate(updatedUser) {
    setCurrentUser(updatedUser);
    sessionStorage.setItem(
      "nileedu_current_user",
      JSON.stringify(updatedUser),
    );
  }

  async function handleLogout() {
    try {
      await logoutFromBackend();
    } finally {
      sessionStorage.removeItem("nileedu_current_user");
      setCurrentUser(null);
      setCurrentPage("Student Dashboard");
    }
  }

  if (isRestoringSession) {
    return <main className="auth-page">Checking your session...</main>;
  }

  if (!currentUser) {
    return <Login onLogin={handleLogin} />;
  }

  const role = currentUser.role;

  const pages =
    role === "Lecturer"
      ? lecturerPages
      : role === "Administrator"
        ? adminPages
        : studentPages;

  let Page;

  if (currentPage === "Student Dashboard") {
    Page = StudentDashboard;
  } else if (currentPage === "Courses & Assignments") {
    Page = CoursesAssignments;
  } else if (currentPage === "Lecturer Dashboard") {
    Page = LecturerDashboard;
  } else if (currentPage === "Administrator Dashboard") {
    Page = AdminDashboard;
  } else if (currentPage === "Grades") {
    Page = Grades;
  } else if (currentPage === "Announcements") {
    Page = Announcements;
  } else {
    Page = Settings;
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="app-brand">
          <span>N</span>
          <div>
            <strong>NileEdu</strong>
            <small>Learning Portal</small>
          </div>
        </div>

        <div className="app-user">
          <div className="avatar">
            {(currentUser.name || role).charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{currentUser.name || role}</strong>
            <small>{role}</small>
          </div>
        </div>

        <nav className="app-nav">
          {pages.map((page) => (
            <button
              type="button"
              key={page}
              className={currentPage === page ? "selected" : ""}
              onClick={() => setCurrentPage(page)}
            >
              {page}
            </button>
          ))}
        </nav>

        <button className="logout-button" type="button" onClick={handleLogout}>
          Sign out
        </button>
      </aside>

      <main className="app-main">
        <header className="app-topbar">
          <span>{currentPage}</span>
        </header>
        <div className="app-page">
          <Page currentUser={currentUser} onUserUpdate={handleUserUpdate} />
        </div>
      </main>
    </div>
  );
}
