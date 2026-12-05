import { useState } from "react";

import {
  enrollStudent,
  addSubmission,
  useNileEduData,
} from "../data/nileeduStore";

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

export default function CoursesAssignments({ currentUser }) {
  const data = useNileEduData();

  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [search, setSearch] = useState("");
  const [responses, setResponses] = useState({});
  const [submissionFiles, setSubmissionFiles] = useState({});
  const [submissionFileLinks, setSubmissionFileLinks] = useState({});
  const [activeAssignment, setActiveAssignment] = useState(null);

  // GET STUDENT ENROLMENTS
  const myEnrollments = data.enrollments.filter(
    (item) => item.studentId === currentUser?.id,
  );

  const enrolledIds = myEnrollments.map((item) => item.courseId);

  // GET PUBLISHED COURSES
  const availableCourses = data.courses.filter(
    (course) => course.published !== false,
  );

  const filteredCourses = availableCourses.filter((course) =>
    `${course.courseName} ${course.courseCode}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  // GET STUDENT'S ENROLLED COURSES
  const myCourses = data.courses.filter((course) =>
    enrolledIds.includes(course.id),
  );

  // GET PUBLISHED ASSIGNMENTS FOR ENROLLED COURSES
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

  // GET STUDENT SUBMISSIONS
  const mySubmissions = data.submissions.filter(
    (submission) => submission.studentId === currentUser?.id,
  );

  // CHECK ASSIGNMENT SUBMISSION STATUS
  function getSubmission(assignmentId) {
    return mySubmissions.find(
      (submission) => submission.assignmentId === assignmentId,
    );
  }

  // SHOW MESSAGE
  function notify(text, error = false) {
    setMessage(text);
    setIsError(error);
  }

  // ENROL IN COURSE
  function handleEnroll(courseId) {
    setMessage("");

    if (currentUser?.role !== "Student") {
      notify("Only students can enrol in courses.", true);
      return;
    }

    const result = enrollStudent(courseId, currentUser);

    notify(result.message, !result.ok);
  }

  // UPDATE ASSIGNMENT RESPONSE
  function handleResponseChange(assignmentId, value) {
    setResponses((previous) => ({
      ...previous,
      [assignmentId]: value,
    }));
  }

  // SUBMIT ASSIGNMENT
  async function handleSubmit(assignment) {
    setMessage("");

    const response = String(responses[assignment.id] || "").trim();
    const file = submissionFiles[assignment.id];

    if (!response && !file) {
      notify("Write a response or attach a document before submitting.", true);
      return;
    }

    if (file && file.size > 1024 * 1024) {
      notify("Please choose a file smaller than 1 MB.", true);
      return;
    }

    if (getSubmission(assignment.id)) {
      notify("You have already submitted this assignment.", true);
      return;
    }

    const stillPublished = data.assignments.some(
      (item) =>
        item.id === assignment.id &&
        item.published !== false &&
        item.status !== "Draft",
    );

    if (!stillPublished) {
      notify("This assignment is no longer available.", true);
      return;
    }

    let fileData = "";

    if (file) {
      try {
        fileData = await readFileAsDataUrl(file);
      } catch {
        notify("Could not read the selected document. Please try again.", true);
        return;
      }
    }

    const result = addSubmission({
      assignmentId: assignment.id,
      studentId: currentUser.id,
      studentName: currentUser.name,
      courseId: assignment.courseId || null,
      courseCode: assignment.courseCode || "",
      assignmentTitle: assignment.title,
      content: response,
      fileName: file?.name || "",
      fileData,
      file,
      fileType: file?.type || "",
      fileSize: file?.size || 0,
      status: "Submitted",
    }, currentUser);

    if (!result.ok) {
      notify(result.message || "Could not submit your assignment. Please try again.", true);
      return;
    }

    setResponses((previous) => ({
      ...previous,
      [assignment.id]: "",
    }));

    setSubmissionFiles((previous) => ({
      ...previous,
      [assignment.id]: null,
    }));

    setActiveAssignment(null);

    notify("Your assignment has been submitted successfully.");
  }

  if (currentUser?.role !== "Student") {
    return (
      <div className="page-content">
        <h1>Courses &amp; Assignments</h1>
        <p className="empty-state">
          This page is available to student accounts only.
        </p>
      </div>
    );
  }

  return (
    <div className="page-content">
      <h1>Courses &amp; Assignments</h1>

      <p>
        Browse courses published by lecturers, enrol in courses and submit your
        assignments.
      </p>

      {message && (
        <p className={isError ? "notice error" : "notice success"}>{message}</p>
      )}

      {/* AVAILABLE COURSES */}
      <section className="content-panel">
        <h2>Available courses</h2>

        <input
          type="text"
          className="feature-search"
          placeholder="Search courses by name or code..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {filteredCourses.length === 0 ? (
          <p className="empty-state">
            {availableCourses.length === 0
              ? "No courses have been published yet. Check again after a lecturer creates a course."
              : "No courses match your search."}
          </p>
        ) : (
          <div className="course-list">
            {filteredCourses.map((course) => {
              const count = data.enrollments.filter(
                (item) => item.courseId === course.id,
              ).length;

              const enrolled = enrolledIds.includes(course.id);
              const full = count >= 40;

              return (
                <article className="course-row" key={course.id}>
                  <div className="course-row-main">
                    <strong>{course.courseName}</strong>

                    <p>{course.courseCode}</p>

                    {course.description && <p>{course.description}</p>}

                    <small>{count}/40 students enrolled</small>
                  </div>

                  {enrolled ? (
                    <button type="button" disabled>
                      Enrolled
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={full}
                      onClick={() => handleEnroll(course.id)}
                    >
                      {full ? "Course full" : "Enroll"}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* MY ENROLLED COURSES */}
      <section className="content-panel">
        <h2>My enrolled courses</h2>

        {myCourses.length === 0 ? (
          <p className="empty-state">
            You have not enrolled in any courses yet.
          </p>
        ) : (
          <div className="course-list">
            {myCourses.map((course) => {
              const studentCount = data.enrollments.filter(
                (item) => item.courseId === course.id,
              ).length;

              return (
                <article className="course-row" key={course.id}>
                  <div>
                    <strong>{course.courseName}</strong>
                    <p>{course.courseCode}</p>
                  </div>

                  <span>{studentCount}/40 students</span>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* MY ASSIGNMENTS */}
      <section className="content-panel">
        <h2>My assignments</h2>

        {myAssignments.length === 0 ? (
          <p className="empty-state">
            No assignments have been published for your enrolled courses yet.
          </p>
        ) : (
          <div className="course-list">
            {myAssignments.map((assignment) => {
              const submission = getSubmission(assignment.id);
              const submitted = Boolean(submission);

              return (
                <article className="course-row" key={assignment.id}>
                  <div className="course-row-main">
                    <strong>{assignment.title || "Untitled assignment"}</strong>

                    <p>{assignment.courseCode}</p>

                    {assignment.description && <p>{assignment.description}</p>}

                    {assignment.instructions && (
                      <p>{assignment.instructions}</p>
                    )}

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
                          <p>Assignment file is not available on the server. Please ask the lecturer to upload it again.</p>
                        )}
                      </div>
                    )}

                    <small>
                      {assignment.deadline
                        ? `Deadline: ${assignment.deadline}`
                        : "No deadline set"}
                    </small>

                    <p>
                      <strong>
                        {submitted ? "Submitted" : "Not submitted"}
                      </strong>
                    </p>

                    {submitted && submission.submittedAt && (
                      <small>
                        Submitted on:{" "}
                        {new Date(submission.submittedAt).toLocaleString()}
                      </small>
                    )}
                    {submitted && submission.fileName && (submission.fileData || submission.file) && (
                      <p>
                        Submitted document:{" "}
                        <a href={submission.fileData || submission.file} target="_blank" rel="noreferrer">
                          Open {submission.fileName}
                        </a>
                        {" | "}
                        <a href={submission.fileData || submission.file} download={submission.fileName}>
                          Download
                        </a>
                      </p>
                    )}
                  </div>

                  <div>
                    {submitted ? (
                      <button type="button" disabled>
                        Submitted
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveAssignment(
                            activeAssignment === assignment.id
                              ? null
                              : assignment.id,
                          )
                        }
                      >
                        {activeAssignment === assignment.id
                          ? "Close"
                          : "Submit assignment"}
                      </button>
                    )}
                  </div>

                  {activeAssignment === assignment.id && !submitted && (
                    <div className="assignment-submission">
                      <label htmlFor={`response-${assignment.id}`}>
                        Your assignment response
                      </label>

                      <textarea
                        id={`response-${assignment.id}`}
                        rows="6"
                        value={responses[assignment.id] || ""}
                        onChange={(e) =>
                          handleResponseChange(assignment.id, e.target.value)
                        }
                        placeholder="Write your assignment response here..."
                      />

                      <label htmlFor={`file-${assignment.id}`}>
                        Attach document (PDF, Word, or text file; maximum 1 MB)
                      </label>

                      <input
                        id={`file-${assignment.id}`}
                        type="file"
                        accept=".pdf,.doc,.docx,.txt,.ppt,.pptx,.xls,.xlsx"
                        onChange={(e) => {
                          const selected = e.target.files?.[0] || null;
                          const previousLink = submissionFileLinks[assignment.id];

                          if (previousLink?.startsWith("blob:")) {
                            URL.revokeObjectURL(previousLink);
                          }

                          setSubmissionFiles((previous) => ({
                            ...previous,
                            [assignment.id]: selected,
                          }));

                          const link = selected ? URL.createObjectURL(selected) : "";
                          setSubmissionFileLinks((previous) => ({
                            ...previous,
                            [assignment.id]: link,
                          }));
                        }}
                      />

                      {submissionFiles[assignment.id] && (
                        <p>
                          Selected document:{" "}
                          <a href={submissionFileLinks[assignment.id]} target="_blank" rel="noreferrer">
                            Open {submissionFiles[assignment.id].name}
                          </a>
                          {" | "}
                          <a href={submissionFileLinks[assignment.id]} download={submissionFiles[assignment.id].name}>
                            Download
                          </a>
                        </p>
                      )}

                      <button
                        type="button"
                        onClick={() => handleSubmit(assignment)}
                      >
                        Submit assignment
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
