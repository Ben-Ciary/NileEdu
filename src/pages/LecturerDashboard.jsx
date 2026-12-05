import { useState } from "react";

import {
  addCourse,
  addAssignment,
  addAnnouncement,
  addGrade,
  publishGrade,
  deleteAssignment,
  useNileEduData,
} from "../data/nileeduStore";

import "../styles/CoursesAssignments.css";

export default function LecturerDashboard({ currentUser }) {
  const data = useNileEduData();

  const [tab, setTab] = useState("Course");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  // COURSE FORM
  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseDescription, setCourseDescription] = useState("");

  // ASSIGNMENT FORM
  const [assignmentTitle, setAssignmentTitle] = useState("");
  const [assignmentCourse, setAssignmentCourse] = useState("");
  const [instructions, setInstructions] = useState("");
  const [deadline, setDeadline] = useState("");
  const [fileName, setFileName] = useState("");
  const [assignmentFile, setAssignmentFile] = useState(null);

  // ANNOUNCEMENT FORM
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");
  const [announcementCourse, setAnnouncementCourse] = useState("");

  // GRADING
  const [scores, setScores] = useState({});
  const [feedback, setFeedback] = useState({});
  const [gradingSubmission, setGradingSubmission] = useState(null);

  // FILTER COURSES BELONGING TO THIS LECTURER
  const myCourses = data.courses.filter(
    (course) =>
      course.lecturerId === currentUser?.id ||
      course.createdBy === currentUser?.id,
  );

  const myCourseIds = myCourses.map((course) => course.id);

  // FILTER RELATED ASSIGNMENTS
  const myAssignments = data.assignments.filter(
    (assignment) =>
      myCourseIds.includes(assignment.courseId) ||
      (!assignment.courseId &&
        myCourses.some(
          (course) => course.courseCode === assignment.courseCode,
        )),
  );

  const myAssignmentIds = myAssignments.map((assignment) => assignment.id);

  // FILTER RELATED SUBMISSIONS
  const mySubmissions = data.submissions.filter((submission) =>
    myAssignmentIds.includes(submission.assignmentId),
  );

  // FILTER RELATED ANNOUNCEMENTS
  const myAnnouncements = data.announcements.filter(
    (announcement) =>
      announcement.createdBy === currentUser?.id ||
      announcement.lecturerId === currentUser?.id,
  );

  // GET STUDENTS ENROLLED IN THE LECTURER'S COURSES
  const myEnrollments = data.enrollments.filter((enrollment) =>
    myCourseIds.includes(enrollment.courseId),
  );

  const enrolledStudentIds = [
    ...new Set(myEnrollments.map((item) => item.studentId)),
  ];

  const myStudents = data.users.filter(
    (user) => enrolledStudentIds.includes(user.id) && user.role === "Student",
  );

  // DISPLAY MESSAGES
  function notify(text, error = false) {
    setMessage(text);
    setIsError(error);
  }

  // GET GRADE LETTER
  function getGradeLetter(score) {
    if (score >= 80) return "A";
    if (score >= 70) return "B";
    if (score >= 60) return "C";
    if (score >= 50) return "D";
    return "F";
  }

  // CREATE COURSE
  function createCourse(e) {
    e.preventDefault();

    setMessage("");

    const result = addCourse(
      {
        courseName: courseName.trim(),
        courseCode: courseCode.trim(),
        description: courseDescription.trim(),
      },
      currentUser,
    );

    if (!result.ok) {
      notify(result.message, true);
      return;
    }

    setCourseName("");
    setCourseCode("");
    setCourseDescription("");

    notify(
      result.pending
        ? "Course request submitted. It is awaiting administrator approval."
        : result.message || "Course created successfully."
    );
  }

  // CREATE ASSIGNMENT
  function createAssignment(e) {
    e.preventDefault();

    setMessage("");

    if (!assignmentCourse) {
      notify("Please select a course.", true);
      return;
    }

    const course = myCourses.find((item) => item.id === assignmentCourse);

    if (!course) {
      notify("Please select one of your own courses.", true);
      return;
    }

    const result = addAssignment(
      {
        title: assignmentTitle.trim(),
        courseId: course.id,
        courseCode: course.courseCode,
        instructions: instructions.trim(),
        deadline,
        fileName,
        file: assignmentFile,
        published: true,
      },
      currentUser,
    );

    if (!result.ok) {
      notify(result.message, true);
      return;
    }

    setAssignmentTitle("");
    setAssignmentCourse("");
    setInstructions("");
    setDeadline("");
    setFileName("");
    setAssignmentFile(null);

    notify("Assignment published successfully.");
  }

  // CREATE ANNOUNCEMENT
  function createAnnouncement(e) {
    e.preventDefault();

    setMessage("");

    const selectedCourse = myCourses.find(
      (course) => course.id === announcementCourse,
    );

    if (!selectedCourse) {
      notify("Please select one of your courses.", true);
      return;
    }

    const result = addAnnouncement(
      {
        title: announcementTitle.trim(),
        message: announcementBody.trim(),
        courseId: selectedCourse?.id || null,
        courseCode: selectedCourse?.courseCode || "",
        audience: "Course Students",
        published: true,
      },
      currentUser,
    );

    if (!result.ok) {
      notify(result.message, true);
      return;
    }

    setAnnouncementTitle("");
    setAnnouncementBody("");
    setAnnouncementCourse("");

    notify("Announcement published successfully.");
  }

  // GRADE STUDENT SUBMISSION
  function gradeSubmission(e, submission) {
    e.preventDefault();

    setMessage("");

    const score = Number(scores[submission.id]);

    if (
      scores[submission.id] === undefined ||
      scores[submission.id] === "" ||
      !Number.isFinite(score) ||
      score < 0 ||
      score > 100
    ) {
      notify("Enter a valid score between 0 and 100.", true);
      return;
    }

    const assignment = myAssignments.find(
      (item) => item.id === submission.assignmentId,
    );

    if (!assignment) {
      notify("The assignment could not be found.", true);
      return;
    }

    const result = addGrade(
      {
        studentId: submission.studentId,
        courseId: assignment.courseId,
        courseCode: assignment.courseCode,
        assignmentId: assignment.id,
        assignmentTitle: assignment.title,
        score,
        grade: getGradeLetter(score),
        feedback: (feedback[submission.id] || "").trim(),
        published: false,
      },
      currentUser,
    );

    if (!result.ok) {
      notify(result.message, true);
      return;
    }

    setGradingSubmission(null);

    notify(result.updated ? "Grade updated successfully." : "Grade saved as unpublished. You can publish it when ready.");
  }

  // PUBLISH A SAVED GRADE
  function handlePublishGrade(gradeId) {
    const result = publishGrade(gradeId, currentUser);

    notify(result.message, !result.ok);
  }

  // DELETE ASSIGNMENT
  function handleDeleteAssignment(assignmentId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this assignment? Its submissions and grades will also be deleted.",
    );

    if (!confirmed) return;

    const result = deleteAssignment(assignmentId, currentUser);

    notify(result.message, !result.ok);
  }

  // PREVENT OTHER ROLES FROM USING THIS PAGE
  if (currentUser?.role !== "Lecturer") {
    return (
      <div className="feature-page">
        <h1>Lecturer Dashboard</h1>
        <p className="empty-state">
          This dashboard is available to lecturer accounts only.
        </p>
      </div>
    );
  }

  return (
    <div className="feature-page">
      <h1>Lecturer Dashboard</h1>

      <p>
        Welcome, {currentUser.name}. Manage your courses, assignments, students,
        grades and announcements.
      </p>

      {message && (
        <p className={isError ? "notice error" : "notice success"}>{message}</p>
      )}

      {/* DASHBOARD STATISTICS */}
      <div className="feature-grid">
        <article className="feature-card">
          <h2>My Courses</h2>
          <p>{myCourses.length} courses</p>
        </article>

        <article className="feature-card">
          <h2>Assignments</h2>
          <p>{myAssignments.length} assignments</p>
        </article>

        <article className="feature-card">
          <h2>My Students</h2>
          <p>{myStudents.length} students</p>
        </article>

        <article className="feature-card">
          <h2>Submissions</h2>
          <p>{mySubmissions.length} submissions</p>
        </article>
      </div>

      {/* DASHBOARD TABS */}
      <div className="feature-tabs">
        {[
          "Course",
          "Assignment",
          "Students",
          "Submissions",
          "Grades",
          "Announcement",
        ].map((item) => (
          <button
            type="button"
            key={item}
            className={tab === item ? "selected" : ""}
            onClick={() => {
              setTab(item);
              setMessage("");
            }}
          >
            {item === "Course"
              ? "Create Course"
              : item === "Assignment"
                ? "Create Assignment"
                : item === "Students"
                  ? "My Students"
                  : item === "Submissions"
                    ? "Submissions"
                    : item === "Grades"
                      ? "Grades"
                      : "Announcements"}
          </button>
        ))}
      </div>

      {/* CREATE COURSE */}
      {tab === "Course" && (
        <>
          <form className="feature-card settings-form" onSubmit={createCourse}>
            <h2>Create a Course</h2>

            <label htmlFor="course-name">Course name</label>

            <input
              id="course-name"
              value={courseName}
              onChange={(e) => setCourseName(e.target.value)}
              placeholder="Example: Introduction to Programming"
              required
            />

            <label htmlFor="course-code">Course code</label>

            <input
              id="course-code"
              value={courseCode}
              onChange={(e) => setCourseCode(e.target.value)}
              placeholder="Example: CSC101"
              required
            />

            <label htmlFor="course-description">Course description</label>

            <textarea
              id="course-description"
              rows="3"
              value={courseDescription}
              onChange={(e) => setCourseDescription(e.target.value)}
              placeholder="Describe the course..."
            />

            <button type="submit">Create Course</button>
          </form>

          <h2>My Courses</h2>

          {myCourses.length === 0 ? (
            <div className="feature-card">
              <p>You have not created any courses yet.</p>
            </div>
          ) : (
            <div className="feature-list">
              {myCourses.map((course) => {
                const studentCount = data.enrollments.filter(
                  (item) => item.courseId === course.id,
                ).length;

                return (
                  <article className="feature-card" key={course.id}>
                    <h2>{course.courseName}</h2>

                    <p>{course.courseCode}</p>

                    <p>{course.description || "No description provided."}</p>

                    <p>Students enrolled: {studentCount}/40</p>

                    <p>
                      Status:{" "}
                      {course.published === false ? "Unpublished" : "Published"}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* CREATE ASSIGNMENT */}
      {tab === "Assignment" && (
        <>
          <form
            className="feature-card settings-form"
            onSubmit={createAssignment}
          >
            <h2>Publish an Assignment</h2>

            {myCourses.length === 0 && (
              <p>Create a course first using the Create Course tab.</p>
            )}

            <label htmlFor="assignment-title">Assignment title</label>

            <input
              id="assignment-title"
              value={assignmentTitle}
              onChange={(e) => setAssignmentTitle(e.target.value)}
              required
            />

            <label htmlFor="assignment-course">Course</label>

            <select
              id="assignment-course"
              value={assignmentCourse}
              onChange={(e) => setAssignmentCourse(e.target.value)}
              required
            >
              <option value="">Select a course</option>

              {myCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.courseCode} — {course.courseName}
                </option>
              ))}
            </select>

            <label htmlFor="assignment-instructions">Instructions</label>

            <textarea
              id="assignment-instructions"
              rows="5"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              required
            />

            <label htmlFor="assignment-deadline">Deadline</label>

            <input
              id="assignment-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />

            <label htmlFor="assignment-file">
              Attach assignment file (optional)
            </label>

            <input
              id="assignment-file"
              type="file"
              onChange={(e) => {
                const selected = e.target.files?.[0] || null;
                setAssignmentFile(selected);
                setFileName(selected?.name || "");
              }}
            />

            {fileName && <p>Selected file: {fileName}</p>}

            <p className="feature-note">
              The current frontend stores the selected filename only. Actual
              file uploads and downloads require backend storage.
            </p>

            <button type="submit" disabled={myCourses.length === 0}>
              Publish Assignment
            </button>
          </form>

          <h2>My Published Assignments</h2>

          {myAssignments.length === 0 ? (
            <div className="feature-card">
              <p>You have not published any assignments yet.</p>
            </div>
          ) : (
            <div className="feature-list">
              {myAssignments.map((assignment) => (
                <article className="feature-card" key={assignment.id}>
                  <span className="feature-tag">{assignment.courseCode}</span>

                  <h2>{assignment.title}</h2>

                  <p>{assignment.instructions}</p>

                  <p>Deadline: {assignment.deadline || "Not specified"}</p>

                  {assignment.fileName && (
                    <div className="feature-card">
                      <p>Assignment attachment: {assignment.fileName}</p>

                      {assignment.file ? (
                        <>
                          <p>
                            <a href={assignment.file} target="_blank" rel="noreferrer">
                              Open document
                            </a>
                            {" | "}
                            <a href={assignment.file} download={assignment.fileName}>
                              Download document
                            </a>
                          </p>
                        </>
                      ) : (
                        <p>File not uploaded to the server. Please attach it again.</p>
                      )}
                    </div>
                  )}

                  <p>
                    Status:{" "}
                    {assignment.published === false ? "Draft" : "Published"}
                  </p>

                  <p>
                    Submissions:{" "}
                    {
                      mySubmissions.filter(
                        (submission) =>
                          submission.assignmentId === assignment.id,
                      ).length
                    }
                  </p>

                  <button
                    type="button"
                    onClick={() => handleDeleteAssignment(assignment.id)}
                  >
                    Delete Assignment
                  </button>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {/* STUDENT ROSTER */}
      {tab === "Students" && (
        <section>
          <h2>My Students</h2>

          <p>
            Students enrolled in your courses. Each course has a maximum
            capacity of 40 students.
          </p>

          {myCourses.length === 0 ? (
            <p className="empty-state">
              Create a course before students can enrol.
            </p>
          ) : (
            myCourses.map((course) => {
              const courseEnrollments = data.enrollments.filter(
                (item) => item.courseId === course.id,
              );

              const students = courseEnrollments
                .map((enrollment) =>
                  data.users.find((user) => user.id === enrollment.studentId),
                )
                .filter((student) => student?.role === "Student");

              return (
                <article className="feature-card" key={course.id}>
                  <h2>
                    {course.courseName} ({course.courseCode})
                  </h2>

                  <p>{students.length}/40 students enrolled</p>

                  {students.length === 0 ? (
                    <p>No students have enrolled yet.</p>
                  ) : (
                    <div className="feature-list">
                      {students.map((student) => (
                        <article className="course-row" key={student.id}>
                          <div>
                            <strong>{student.name}</strong>
                            <p>
                              Student ID: {student.studentId || "Not provided"}
                            </p>
                          </div>

                          <span>Enrolled</span>
                        </article>
                      ))}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* REVIEW STUDENT SUBMISSIONS */}
      {tab === "Submissions" && (
        <section>
          <h2>Student Submissions</h2>

          <p>Review students' submitted assignment responses.</p>

          {myAssignments.length === 0 ? (
            <p className="empty-state">
              You have not created any assignments yet.
            </p>
          ) : (
            myAssignments.map((assignment) => {
              const submissions = mySubmissions.filter(
                (submission) => submission.assignmentId === assignment.id,
              );

              const enrolledStudents = data.enrollments
                .filter(
                  (enrollment) => enrollment.courseId === assignment.courseId,
                )
                .map((enrollment) =>
                  data.users.find((user) => user.id === enrollment.studentId),
                )
                .filter(Boolean);

              return (
                <article className="feature-card" key={assignment.id}>
                  <h2>{assignment.title}</h2>

                  <p>{assignment.courseCode}</p>

                  <p>Submitted: {submissions.length}</p>

                  <p>
                    Not submitted:{" "}
                    {Math.max(0, enrolledStudents.length - submissions.length)}
                  </p>

                  {submissions.length === 0 ? (
                    <p>No submissions received yet.</p>
                  ) : (
                    submissions.map((submission) => {
                      const savedGrade = data.grades.find(
                        (grade) =>
                          grade.assignmentId === assignment.id &&
                          grade.studentId === submission.studentId,
                      );

                      return (
                        <article className="course-row" key={submission.id}>
                          <div className="course-row-main">
                            <strong>{submission.studentName}</strong>

                            <p>
                              Submitted:{" "}
                              {submission.submittedAt
                                ? new Date(
                                    submission.submittedAt,
                                  ).toLocaleString()
                                : "Date unavailable"}
                            </p>

                            <p>
                              {submission.content ||
                                "No written response provided."}
                            </p>

                            {submission.fileName && (
                              <div className="feature-card">
                                <p>Submitted document: {submission.fileName}</p>

                                {(submission.fileData || submission.file) ? (
                                  <>
                                    <p>
                                      <a href={submission.fileData || submission.file} target="_blank" rel="noreferrer">
                                        Open submitted document
                                      </a>
                                      {" | "}
                                      <a href={submission.fileData || submission.file} download={submission.fileName}>
                                        Download document
                                      </a>
                                    </p>
                                  </>
                                ) : (
                                  <p>File is not available on the server.</p>
                                )}
                              </div>
                            )}

                            {savedGrade && (
                              <p>
                                Grade: {savedGrade.score}/100 (
                                {savedGrade.grade}) —{" "}
                                {savedGrade.published
                                  ? "Published"
                                  : "Not published"}
                              </p>
                            )}
                          </div>

                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setGradingSubmission(
                                  gradingSubmission === submission.id
                                    ? null
                                    : submission.id,
                                )
                              }
                            >
                              {gradingSubmission === submission.id
                                ? "Close grading"
                                : savedGrade
                                  ? "Update grade"
                                  : "Grade submission"}
                            </button>
                          </div>

                          {gradingSubmission === submission.id && (
                            <form
                              className="settings-form"
                              onSubmit={(e) => gradeSubmission(e, submission)}
                            >
                              <label htmlFor={`score-${submission.id}`}>
                                Score (0–100)
                              </label>

                              <input
                                id={`score-${submission.id}`}
                                type="number"
                                min="0"
                                max="100"
                                step="0.01"
                                value={
                                  scores[submission.id] ??
                                  savedGrade?.score ??
                                  ""
                                }
                                onChange={(e) =>
                                  setScores((previous) => ({
                                    ...previous,
                                    [submission.id]: e.target.value,
                                  }))
                                }
                                required
                              />

                              <label htmlFor={`feedback-${submission.id}`}>
                                Feedback
                              </label>

                              <textarea
                                id={`feedback-${submission.id}`}
                                rows="3"
                                value={
                                  feedback[submission.id] ??
                                  savedGrade?.feedback ??
                                  ""
                                }
                                onChange={(e) =>
                                  setFeedback((previous) => ({
                                    ...previous,
                                    [submission.id]: e.target.value,
                                  }))
                                }
                              />

                              <button type="submit">Save Grade</button>
                            </form>
                          )}
                        </article>
                      );
                    })
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* GRADE MANAGEMENT */}
      {tab === "Grades" && (
        <section>
          <h2>Grades</h2>

          <p>Review grades and publish results for students.</p>

          {data.grades.filter((grade) => myCourseIds.includes(grade.courseId))
            .length === 0 ? (
            <p className="empty-state">No grades have been recorded yet.</p>
          ) : (
            <div className="feature-list">
              {data.grades
                .filter((grade) => myCourseIds.includes(grade.courseId))
                .map((grade) => {
                  const student = data.users.find(
                    (user) => user.id === grade.studentId,
                  );

                  return (
                    <article className="feature-card" key={grade.id}>
                      <h2>{student?.name || grade.studentName || "Student"}</h2>

                      <p>Student ID: {student?.studentId || "Not provided"}</p>

                      <p>Course: {grade.courseCode}</p>

                      <p>Assignment: {grade.assignmentTitle || "Assignment"}</p>

                      <p>Score: {grade.score}/100</p>

                      <p>
                        Grade:{" "}
                        {grade.grade || getGradeLetter(Number(grade.score))}
                      </p>

                      {grade.feedback && <p>Feedback: {grade.feedback}</p>}

                      <p>
                        Status: {grade.published ? "Published" : "Unpublished"}
                      </p>

                      {!grade.published && (
                        <button
                          type="button"
                          onClick={() => handlePublishGrade(grade.id)}
                        >
                          Publish Grade
                        </button>
                      )}
                    </article>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* ANNOUNCEMENTS */}
      {tab === "Announcement" && (
        <>
          <form
            className="feature-card settings-form"
            onSubmit={createAnnouncement}
          >
            <h2>Post an Announcement</h2>

            <label htmlFor="announcement-title">Announcement title</label>

            <input
              id="announcement-title"
              value={announcementTitle}
              onChange={(e) => setAnnouncementTitle(e.target.value)}
              required
            />

            <label htmlFor="announcement-course">Audience</label>

            <select
              id="announcement-course"
              value={announcementCourse}
              onChange={(e) => setAnnouncementCourse(e.target.value)}
              required
            >
              <option value="">Select one of your courses</option>

              {myCourses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.courseCode} — {course.courseName}
                </option>
              ))}
            </select>

            <label htmlFor="announcement-body">Message</label>

            <textarea
              id="announcement-body"
              rows="5"
              value={announcementBody}
              onChange={(e) => setAnnouncementBody(e.target.value)}
              required
            />

            <button type="submit">Publish Announcement</button>
          </form>

          <h2>My Announcements</h2>

          {myAnnouncements.length === 0 ? (
            <p className="empty-state">
              You have not posted any announcements yet.
            </p>
          ) : (
            <div className="feature-list">
              {myAnnouncements.map((announcement) => (
                <article className="feature-card" key={announcement.id}>
                  <h2>{announcement.title}</h2>

                  <p>{announcement.message || announcement.body || ''}</p>

                  <small>{announcement.courseCode || "All Students"}</small>

                  <p>
                    Posted:{" "}
                    {announcement.createdAt
                      ? new Date(announcement.createdAt).toLocaleDateString()
                      : "Date unavailable"}
                  </p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
