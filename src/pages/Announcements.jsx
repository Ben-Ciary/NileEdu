import { useState } from "react";
import { useNileEduData } from "../data/nileeduStore";
import "../styles/CoursesAssignments.css";

export default function Announcements({ currentUser }) {
  const data = useNileEduData();
  const [search, setSearch] = useState("");

  const isStudent = currentUser?.role === "Student";
  const isLecturer = currentUser?.role === "Lecturer";
  const isAdmin = currentUser?.role === "Administrator";

  const enrolledCourseIds = data.enrollments
    .filter((item) => item.studentId === currentUser?.id)
    .map((item) => item.courseId);

  const enrolledCourses = data.courses.filter((course) =>
    enrolledCourseIds.includes(course.id),
  );

  const lecturerCourses = data.courses.filter(
    (course) => course.lecturerId === currentUser?.id,
  );

  const visibleAnnouncements = data.announcements.filter((item) => {
    if (item.published === false) return false;

    const audience = (item.audience || "").toLowerCase();
    const courseCode = (item.courseCode || item.course || "").toLowerCase();
    const hasCourseTarget =
      Boolean(item.courseId) ||
      (courseCode && courseCode !== "all students");

    const hasStudentCourseAccess = enrolledCourses.some(
      (course) =>
        course.id === item.courseId ||
        (courseCode &&
          (course.courseCode || course.code || "").toLowerCase() ===
            courseCode),
    );

    if (isStudent) {
      if (audience === "lecturers") return false;

      if (hasCourseTarget) {
        if (!hasStudentCourseAccess) return false;
      } else if (
        !["", "students", "all students"].includes(audience)
      ) {
        return false;
      }
    }

    if (isLecturer) {
      const createdByLecturer =
        item.createdBy === currentUser?.id ||
        item.creatorId === currentUser?.id ||
        item.lecturerId === currentUser?.id;

      const belongsToLecturerCourse = lecturerCourses.some(
        (course) =>
          course.id === item.courseId ||
          (courseCode &&
            (course.courseCode || course.code || "").toLowerCase() ===
              courseCode),
      );

      if (
        audience !== "lecturers" &&
        !createdByLecturer &&
        !belongsToLecturerCourse
      ) {
        return false;
      }
    }

    if (!isStudent && !isLecturer && !isAdmin) return false;

    const text = [
      item.title,
      item.courseCode,
      item.course,
      item.body,
      item.message,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return text.includes(search.trim().toLowerCase());
  });

  return (
    <div className="page-content">
      <h1>Announcements</h1>

      <p>
        {isStudent
          ? "Read announcements published for your courses."
          : isLecturer
            ? "View announcements you created and announcements related to your courses."
            : "View published announcements across the system."}
      </p>

      <section className="content-panel">
        <label htmlFor="announcement-search">Search announcements</label>

        <input
          id="announcement-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search announcements"
        />

        {visibleAnnouncements.length === 0 ? (
          <p className="empty-state">
            No published announcements are available for you yet.
          </p>
        ) : (
          <div className="course-list">
            {visibleAnnouncements.map((item) => (
              <article className="course-row" key={item.id}>
                <div>
                  <strong>{item.title || "Announcement"}</strong>

                  <p>{item.courseCode || item.course || item.audience || "All Students"}</p>

                  <p>{item.body || item.message || ""}</p>
                </div>

                <span>
                  {item.date ||
                    (item.createdAt
                      ? new Date(item.createdAt).toLocaleDateString()
                      : "")}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
