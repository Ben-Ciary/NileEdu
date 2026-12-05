import { useNileEduData } from "../data/nileeduStore";

export default function StudentDashboard({ currentUser }) {
  const data = useNileEduData();

  // GET THE STUDENT'S ENROLLED COURSES
  const myEnrollments = data.enrollments.filter(
    (item) => item.studentId === currentUser?.id,
  );

  const myCourseIds = myEnrollments.map((item) => item.courseId);

  const myCourses = data.courses.filter(
    (course) => myCourseIds.includes(course.id) && course.published !== false,
  );

  // GET ASSIGNMENTS FOR THE STUDENT'S COURSES
  const myAssignments = data.assignments.filter((assignment) => {
    if (assignment.published === false || assignment.status === "Draft") {
      return false;
    }

    return myCourses.some(
      (course) =>
        (assignment.courseId && assignment.courseId === course.id) ||
        (!assignment.courseId && assignment.courseCode === course.courseCode),
    );
  });

  // GET THE STUDENT'S SUBMISSIONS
  const mySubmissions = data.submissions.filter(
    (submission) => submission.studentId === currentUser?.id,
  );

  // CHECK WHETHER EACH ASSIGNMENT HAS BEEN SUBMITTED
  const assignmentsWithStatus = myAssignments.map((assignment) => {
    const submission = mySubmissions.find(
      (item) => item.assignmentId === assignment.id,
    );

    return {
      ...assignment,
      submitted: Boolean(submission),
      submission,
    };
  });

  const pendingAssignments = assignmentsWithStatus.filter(
    (assignment) => !assignment.submitted,
  );

  // GET PUBLISHED GRADES
  const myGrades = data.grades.filter(
    (grade) => grade.studentId === currentUser?.id && grade.published !== false,
  );

  return (
    <div className="page-content">
      <h1>Student Dashboard</h1>

      <p>Welcome, {currentUser?.name || "Student"}.</p>

      {/* DASHBOARD STATISTICS */}
      <div className="stat-grid">
        <div className="stat-card">
          <span>My courses</span>
          <strong>{myCourses.length}</strong>
        </div>

        <div className="stat-card">
          <span>Assignments</span>
          <strong>{myAssignments.length}</strong>
        </div>

        <div className="stat-card">
          <span>Pending assignments</span>
          <strong>{pendingAssignments.length}</strong>
        </div>

        <div className="stat-card">
          <span>Published grades</span>
          <strong>{myGrades.length}</strong>
        </div>
      </div>

      {/* ENROLLED COURSES */}
      <section className="content-panel">
        <h2>My enrolled courses</h2>

        {myCourses.length === 0 ? (
          <p className="empty-state">
            You are not enrolled in any courses yet. Open Courses &amp;
            Assignments to browse available courses.
          </p>
        ) : (
          <div className="course-list">
            {myCourses.map((course) => {
              const courseAssignments = myAssignments.filter(
                (assignment) =>
                  (assignment.courseId && assignment.courseId === course.id) ||
                  (!assignment.courseId &&
                    assignment.courseCode === course.courseCode),
              );

              return (
                <article className="course-row" key={course.id}>
                  <div>
                    <strong>{course.courseName}</strong>
                    <p>{course.courseCode}</p>
                  </div>

                  <span>{courseAssignments.length} assignments</span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* STUDENT ASSIGNMENTS */}
      <section className="content-panel">
        <h2>My assignments</h2>

        {myAssignments.length === 0 ? (
          <p className="empty-state">
            There are no assignments for your courses yet.
          </p>
        ) : (
          <div className="course-list">
            {assignmentsWithStatus.map((assignment) => (
              <article className="course-row" key={assignment.id}>
                <div>
                  <strong>{assignment.title}</strong>
                  <p>{assignment.courseCode}</p>

                  <p>
                    {assignment.deadline
                      ? `Deadline: ${assignment.deadline}`
                      : "No deadline set"}
                  </p>
                </div>

                <span>
                  {assignment.submitted ? "Submitted" : "Not submitted"}
                </span>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* PUBLISHED GRADES */}
      <section className="content-panel">
        <h2>Recent published grades</h2>

        {myGrades.length === 0 ? (
          <p className="empty-state">No grades have been published yet.</p>
        ) : (
          <div className="course-list">
            {myGrades.map((grade) => (
              <article className="course-row" key={grade.id}>
                <div>
                  <strong>
                    {grade.assignmentTitle ||
                      grade.title ||
                      "Course assessment"}
                  </strong>

                  <p>{grade.courseCode || "Course grade"}</p>
                </div>

                <strong>{grade.grade ?? grade.score ?? "Graded"}</strong>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
