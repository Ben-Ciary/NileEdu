import { useState } from "react";
import { useNileEduData } from "../data/nileeduStore";
import "../styles/CoursesAssignments.css";

export default function Grades({ currentUser }) {
  const data = useNileEduData();
  const [search, setSearch] = useState("");

  const isStudent = currentUser?.role === "Student";
  const isLecturer = currentUser?.role === "Lecturer";
  const isAdmin = currentUser?.role === "Administrator";

  // Find courses managed by this lecturer.
  const lecturerCourses = data.courses.filter(
    (course) =>
      course.lecturerId === currentUser?.id ||
      course.createdBy === currentUser?.id,
  );

  const lecturerCourseIds = lecturerCourses.map((course) => course.id);
  const lecturerCourseCodes = lecturerCourses.map(
    (course) => course.courseCode || course.code,
  );

  const visibleGrades = data.grades.filter((grade) => {
    // Students see only their own published grades.
    if (isStudent) {
      if (grade.studentId !== currentUser?.id) return false;
      if (grade.published !== true) return false;
    }

    // Lecturers see grades belonging to their own courses,
    // including unpublished grades.
    if (isLecturer) {
      const belongsToLecturer =
        lecturerCourseIds.includes(grade.courseId) ||
        lecturerCourseCodes.includes(grade.courseCode);

      if (!belongsToLecturer) return false;
    }

    // Administrators can view all grades.
    if (!isStudent && !isLecturer && !isAdmin) return false;

    const text = [
      grade.courseCode,
      grade.course,
      grade.assessment,
      grade.assignmentTitle,
      grade.studentName,
      grade.studentNumber,
      grade.feedback,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return text.includes(search.trim().toLowerCase());
  });

  function getGradeLabel(grade) {
    return grade.grade ?? grade.mark ?? grade.score ?? "—";
  }

  function getCourseLabel(grade) {
    const course = data.courses.find(
      (item) =>
        item.id === grade.courseId ||
        (grade.courseCode &&
          (item.courseCode === grade.courseCode ||
            item.code === grade.courseCode)),
    );

    return (
      grade.courseCode ||
      grade.course ||
      course?.courseName ||
      course?.name ||
      "Course not specified"
    );
  }

  return (
    <div className="page-content">
      <h1>
        {isStudent ? "My Grades" : isLecturer ? "Gradebook" : "All Grades"}
      </h1>

      <p>
        {isStudent
          ? "Your marks and lecturer feedback appear here after publication."
          : isLecturer
            ? "Review grades for your courses. Unpublished grades are visible only to you until you publish them."
            : "View grades recorded across the system."}
      </p>

      <section className="content-panel">
        <label htmlFor="grade-search">Search grades</label>

        <input
          id="grade-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by course, assessment or student"
        />

        {visibleGrades.length === 0 ? (
          <p className="empty-state">
            {isStudent
              ? "You have no published grades yet."
              : isLecturer
                ? "There are no grades recorded for your courses yet."
                : "No grades are available yet."}
          </p>
        ) : (
          <div className="course-list">
            {visibleGrades.map((grade) => (
              <article className="course-row" key={grade.id}>
                <div>
                  <strong>
                    {grade.assessment || grade.assignmentTitle || "Assessment"}
                  </strong>

                  <p>{getCourseLabel(grade)}</p>

                  {!isStudent && (
                    <p>
                      Student: {grade.studentName || "Student"}
                      {grade.studentNumber ? ` (${grade.studentNumber})` : ""}
                    </p>
                  )}

                  {grade.feedback && <p>Feedback: {grade.feedback}</p>}

                  {!isStudent && (
                    <p>
                      Status:{" "}
                      {grade.published === true ? "Published" : "Not published"}
                    </p>
                  )}
                </div>

                <div>
                  <strong>{getGradeLabel(grade)}</strong>

                  {grade.maxMark && <p>/ {grade.maxMark}</p>}

                  {grade.score !== undefined &&
                    grade.grade &&
                    grade.grade !== grade.score && <p>Grade: {grade.grade}</p>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
