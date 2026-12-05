import { useEffect, useMemo, useState } from "react";
import {
  approveUser,
  rejectUser,
  addCourse,
  assignCourseLecturer,
  adminEnrollStudent,
  adminRemoveStudent,
  approveChangeRequest,
  rejectChangeRequest,
  addAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  useNileEduData,
} from "../data/nileeduStore";
import {
  getBackendAccounts,
  adminAccountAction,
} from "../services/authApi";
import { syncBackendAccounts, syncBackendUser } from "../data/nileeduStore";
import "../styles/CoursesAssignments.css";

export default function AdminDashboard({ currentUser }) {
  const data = useNileEduData();

  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");

  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementMessage, setAnnouncementMessage] = useState("");
  const [announcementAudience, setAnnouncementAudience] = useState("Students");
  const [editingAnnouncementId, setEditingAnnouncementId] = useState(null);
  const [editAnnouncementTitle, setEditAnnouncementTitle] = useState("");
  const [editAnnouncementMessage, setEditAnnouncementMessage] = useState("");

  const [courseName, setCourseName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [courseDescription, setCourseDescription] = useState("");
  const [selectedLecturer, setSelectedLecturer] = useState("");

  const [lecturerSelections, setLecturerSelections] = useState({});
  const [studentSelections, setStudentSelections] = useState({});

  useEffect(() => {
    let cancelled = false;

    async function loadAccounts() {
      const result = await getBackendAccounts();

      if (cancelled) return;

      if (result.ok) {
        syncBackendAccounts(result.accounts);
      } else {
        setMessage(result.message || "Could not load backend accounts.");
      }
    }

    loadAccounts();

    return () => {
      cancelled = true;
    };
  }, []);

  const users = data.users || [];
  const courses = data.courses || [];
  const enrollments = data.enrollments || [];
  const assignments = data.assignments || [];
  const submissions = data.submissions || [];
  const announcements = data.announcements || [];
  const pendingChangeRequests = (data.changeRequests || []).filter(
    (request) => request.status === "Pending"
  );

  const lecturers = users.filter(
    (user) =>
      user.role === "Lecturer" &&
      user.active !== false &&
      user.approved === true,
  );

  const students = users.filter(
    (user) => user.role === "Student" && user.active !== false,
  );

  const pendingUsers = users.filter(
    (user) =>
      user.backendProfileId &&
      user.approved === false &&
      user.status !== "Rejected",
  );

  const studentCount = students.length;
  const lecturerCount = users.filter((user) => user.role === "Lecturer").length;
  const administratorCount = users.filter(
    (user) => user.role === "Administrator",
  ).length;

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      const text = [
        user.name,
        user.email,
        user.studentId,
        user.staffId,
        user.role,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return text.includes(query);
    });
  }, [users, search]);

  function showResult(result, successMessage) {
    if (!result?.ok) {
      setMessage(result?.message || "The operation could not be completed.");
      return false;
    }

    setMessage(result.message || successMessage);
    return true;
  }

  async function performAccountAction(userId, action) {
    const account = data.users.find((user) => user.id === userId);

    if (!account?.backendProfileId) {
      setMessage("This account is not connected to the backend.");
      return;
    }

    const result = await adminAccountAction(
      account.backendProfileId,
      action,
    );

    if (!result.ok) {
      setMessage(result.message || "The account action failed.");
      return;
    }

    if (result.account) {
      syncBackendUser(result.account);
    }

    setMessage(result.message || "Account updated successfully.");
  }

  function handleApprove(userId) {
    performAccountAction(userId, "approve");
  }

  function handleReject(userId) {
    const confirmed = window.confirm(
      "Are you sure you want to reject this account?",
    );

    if (confirmed) {
      performAccountAction(userId, "reject");
    }
  }

  function handleToggleActive(userId) {
    const account = data.users.find((user) => user.id === userId);
    if (!account) return;

    performAccountAction(
      userId,
      account.active === false ? "toggle-active" : "toggle-active",
    );
  }

  function handleApproveChange(requestId) {
    const result = approveChangeRequest(requestId, currentUser);
    showResult(result, "Change request approved successfully.");
  }

  function handleRejectChange(requestId) {
    const confirmed = window.confirm(
      "Are you sure you want to reject this change request?"
    );

    if (!confirmed) return;

    const result = rejectChangeRequest(requestId, currentUser);
    showResult(result, "Change request rejected.");
  }

  function formatChangeValue(value) {
    if (typeof value === "string") return value;

    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  function handleCreateAnnouncement(event) {
    event.preventDefault();

    const result = addAnnouncement(
      {
        title: announcementTitle.trim(),
        message: announcementMessage.trim(),
        audience: announcementAudience === "Lecturers" ? "Lecturers" : "All Students",
        published: true,
      },
      currentUser,
    );

    if (!showResult(result, "Announcement published successfully.")) return;

    setAnnouncementTitle("");
    setAnnouncementMessage("");
  }

  function handleStartEditAnnouncement(announcement) {
    setEditingAnnouncementId(announcement.id);
    setEditAnnouncementTitle(announcement.title || "");
    setEditAnnouncementMessage(
      announcement.message || announcement.body || "",
    );
  }

  function handleCancelEditAnnouncement() {
    setEditingAnnouncementId(null);
    setEditAnnouncementTitle("");
    setEditAnnouncementMessage("");
  }

  function handleUpdateAnnouncement(event) {
    event.preventDefault();

    const result = updateAnnouncement(
      editingAnnouncementId,
      {
        title: editAnnouncementTitle.trim(),
        message: editAnnouncementMessage.trim(),
      },
      currentUser,
    );

    if (!showResult(result, "Announcement updated successfully.")) return;

    handleCancelEditAnnouncement();
  }

  function handleDeleteAnnouncement(announcementId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this announcement?",
    );

    if (!confirmed) return;

    const result = deleteAnnouncement(announcementId, currentUser);

    if (showResult(result, "Announcement deleted successfully.") &&
        editingAnnouncementId === announcementId) {
      handleCancelEditAnnouncement();
    }
  }

  function handleCreateCourse(event) {
    event.preventDefault();

    if (!selectedLecturer) {
      setMessage("Please select a lecturer for this course.");
      return;
    }

    const lecturer = lecturers.find((user) => user.id === selectedLecturer);

    if (!lecturer) {
      setMessage("Please select a valid, approved lecturer.");
      return;
    }

    const result = addCourse(
      {
        courseName,
        courseCode,
        description: courseDescription,
        lecturerId: lecturer.id,
        lecturerName: lecturer.name,
        published: true,
      },
      currentUser,
    );

    if (!showResult(result, "Course created successfully.")) return;

    setCourseName("");
    setCourseCode("");
    setCourseDescription("");
    setSelectedLecturer("");
  }

  function handleAssignLecturer(courseId) {
    const lecturerId = lecturerSelections[courseId];

    if (!lecturerId) {
      setMessage("Select a lecturer first.");
      return;
    }

    const result = assignCourseLecturer(courseId, lecturerId, currentUser);

    showResult(result, "Lecturer assigned successfully.");
  }

  function handleAddStudent(courseId) {
    const studentId = studentSelections[courseId];

    if (!studentId) {
      setMessage("Select a student first.");
      return;
    }

    const result = adminEnrollStudent(courseId, studentId, currentUser);

    if (!showResult(result, "Student enrolled successfully.")) return;

    setStudentSelections((previous) => ({
      ...previous,
      [courseId]: "",
    }));
  }

  function handleRemoveStudent(courseId, studentId) {
    const confirmed = window.confirm("Remove this student from the course?");

    if (!confirmed) return;

    const result = adminRemoveStudent(courseId, studentId, currentUser);

    showResult(result, "Student removed from the course.");
  }

  function getUserStatus(user) {
    if (user.status === "Rejected") return "Rejected";
    if (user.approved === false) return "Pending approval";
    if (user.active === false) return "Inactive";
    return "Active";
  }

  function getCourseName(course) {
    return course.courseName || course.name || "Unnamed course";
  }

  function getCourseCode(course) {
    return course.courseCode || course.code || "No course code";
  }

  function getLecturerName(course) {
    const lecturer = users.find((user) => user.id === course.lecturerId);

    return lecturer?.name || "Lecturer not assigned";
  }

  function getCourseStudents(courseId) {
    return enrollments
      .filter((item) => item.courseId === courseId)
      .map((enrollment) => ({
        ...enrollment,
        student: users.find((user) => user.id === enrollment.studentId),
      }))
      .filter((item) => item.student);
  }

  return (
    <div className="feature-page">
      <h1>Administrator Dashboard</h1>
      <p>
        Manage accounts, create courses, assign lecturers and enrol students.
      </p>

      <div className="feature-grid">
        <article className="feature-card">
          <h2>Total Users</h2>
          <p>{users.length}</p>
        </article>

        <article className="feature-card">
          <h2>Students</h2>
          <p>{studentCount}</p>
        </article>

        <article className="feature-card">
          <h2>Lecturers</h2>
          <p>{lecturerCount}</p>
        </article>

        <article className="feature-card">
          <h2>Administrators</h2>
          <p>{administratorCount}</p>
        </article>

        <article className="feature-card">
          <h2>Courses</h2>
          <p>{courses.length}</p>
        </article>

        <article className="feature-card">
          <h2>Assignments</h2>
          <p>{assignments.length}</p>
        </article>

        <article className="feature-card">
          <h2>Submissions</h2>
          <p>{submissions.length}</p>
        </article>

        <article className="feature-card">
          <h2>Announcements</h2>
          <p>{announcements.length}</p>
        </article>
      </div>

      {message && (
        <p className="feature-message" role="status">
          {message}
        </p>
      )}

      <section className="content-panel">
        <h2>Account Approvals</h2>
        <p>Review student, lecturer, and administrator accounts waiting for approval.</p>

        {pendingUsers.length === 0 ? (
          <p className="empty-state">
            There are no accounts waiting for approval.
          </p>
        ) : (
          <div className="course-list">
            {pendingUsers.map((user) => (
              <article className="course-row" key={user.id}>
                <div>
                  <strong>{user.name || "Unnamed user"}</strong>
                  <p>{user.role}</p>
                  <p>{user.email || "No email provided"}</p>
                  <p>Pending approval</p>
                </div>

                <div>
                  <button type="button" onClick={() => handleApprove(user.id)}>
                    Approve Account
                  </button>
                  <button type="button" onClick={() => handleReject(user.id)}>
                    Reject Account
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="content-panel">
        <h2>Pending Change Requests</h2>
        <p>
          Review changes submitted by students and lecturers before they
          become effective.
        </p>

        {pendingChangeRequests.length === 0 ? (
          <p className="empty-state">
            There are no pending change requests.
          </p>
        ) : (
          <div className="course-list">
            {pendingChangeRequests.map((request) => (
              <article className="course-row" key={request.id}>
                <div>
                  <strong>{request.requesterName || "Unknown user"}</strong>
                  <p>
                    {request.requesterRole} · {request.targetType} ·{" "}
                    {request.action}
                  </p>
                  <p>{request.description}</p>
                  <p>
                    Submitted:{" "}
                    {request.requestedAt
                      ? new Date(request.requestedAt).toLocaleString()
                      : "Date unavailable"}
                  </p>

                  <strong>Requested changes:</strong>
                  {Object.entries(request.changes || {}).length === 0 ? (
                    <p>No change details provided.</p>
                  ) : (
                    <ul>
                      {Object.entries(request.changes || {}).map(
                        ([field, value]) => (
                          <li key={field}>
                            <strong>{field}:</strong>{" "}
                            {formatChangeValue(value)}
                          </li>
                        )
                      )}
                    </ul>
                  )}
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => handleApproveChange(request.id)}
                  >
                    Approve Changes
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRejectChange(request.id)}
                  >
                    Reject Changes
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="content-panel">
        <h2>Announcement Management</h2>
        <p>Publish important announcements and manage existing notices.</p>

        <form onSubmit={handleCreateAnnouncement}>
          <label htmlFor="admin-announcement-title">Announcement title</label>
          <input
            id="admin-announcement-title"
            className="feature-search"
            value={announcementTitle}
            onChange={(event) => setAnnouncementTitle(event.target.value)}
            placeholder="Enter announcement title"
            required
          />

          <label htmlFor="admin-announcement-message">Message</label>
          <textarea
            id="admin-announcement-message"
            className="feature-search"
            rows="4"
            value={announcementMessage}
            onChange={(event) => setAnnouncementMessage(event.target.value)}
            placeholder="Write your announcement"
            required
          />

          <label htmlFor="admin-announcement-audience">Audience</label>
          <select
            id="admin-announcement-audience"
            value={announcementAudience}
            onChange={(event) => setAnnouncementAudience(event.target.value)}
            required
          >
            <option value="Students">Students</option>
            <option value="Lecturers">Lecturers</option>
          </select>
          <button type="submit">Publish Announcement</button>
        </form>

        <h3>Existing Announcements</h3>

        {announcements.length === 0 ? (
          <p className="empty-state">No announcements have been published yet.</p>
        ) : (
          <div className="course-list">
            {announcements.map((announcement) => (
              <article className="feature-card" key={announcement.id}>
                {editingAnnouncementId === announcement.id ? (
                  <form onSubmit={handleUpdateAnnouncement}>
                    <label htmlFor={`edit-announcement-title-${announcement.id}`}>
                      Announcement title
                    </label>
                    <input
                      id={`edit-announcement-title-${announcement.id}`}
                      className="feature-search"
                      value={editAnnouncementTitle}
                      onChange={(event) =>
                        setEditAnnouncementTitle(event.target.value)
                      }
                      required
                    />

                    <label htmlFor={`edit-announcement-message-${announcement.id}`}>
                      Message
                    </label>
                    <textarea
                      id={`edit-announcement-message-${announcement.id}`}
                      className="feature-search"
                      rows="4"
                      value={editAnnouncementMessage}
                      onChange={(event) =>
                        setEditAnnouncementMessage(event.target.value)
                      }
                      required
                    />

                    <button type="submit">Save Changes</button>
                    <button
                      type="button"
                      onClick={handleCancelEditAnnouncement}
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <>
                    <h3>{announcement.title || "Announcement"}</h3>
                    <p>
                      {announcement.message || announcement.body || ""}
                    </p>
                    <p>
                      Audience:{" "}
                      {announcement.courseCode ||
                        announcement.audience ||
                        "All Students"}
                    </p>
                    <p>
                      Status: {announcement.published === false ? "Unpublished" : "Published"}
                    </p>
                    <p>
                      Posted:{" "}
                      {announcement.createdAt
                        ? new Date(announcement.createdAt).toLocaleDateString()
                        : "Date unavailable"}
                    </p>

                    <button
                      type="button"
                      onClick={() => handleStartEditAnnouncement(announcement)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAnnouncement(announcement.id)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="content-panel">
        <h2>Create a Course</h2>
        <p>Create a course and assign an approved lecturer to teach it.</p>

        {lecturers.length === 0 ? (
          <p className="empty-state">
            No approved lecturers are available. Approve a lecturer account
            first.
          </p>
        ) : (
          <form onSubmit={handleCreateCourse}>
            <label htmlFor="admin-course-name">Course name</label>
            <input
              id="admin-course-name"
              className="feature-search"
              value={courseName}
              onChange={(event) => setCourseName(event.target.value)}
              placeholder="Enter course name"
              required
            />

            <label htmlFor="admin-course-code">Course code</label>
            <input
              id="admin-course-code"
              className="feature-search"
              value={courseCode}
              onChange={(event) => setCourseCode(event.target.value)}
              placeholder="Example: CSC301"
              required
            />

            <label htmlFor="admin-course-description">Description</label>
            <textarea
              id="admin-course-description"
              className="feature-search"
              value={courseDescription}
              onChange={(event) => setCourseDescription(event.target.value)}
              placeholder="Describe this course"
              rows="3"
            />

            <label htmlFor="admin-course-lecturer">Assign lecturer</label>
            <select
              id="admin-course-lecturer"
              className="feature-search"
              value={selectedLecturer}
              onChange={(event) => setSelectedLecturer(event.target.value)}
              required
            >
              <option value="">Select a lecturer</option>
              {lecturers.map((lecturer) => (
                <option key={lecturer.id} value={lecturer.id}>
                  {lecturer.name} ({lecturer.staffId || lecturer.email})
                </option>
              ))}
            </select>

            <button type="submit">Create Course</button>
          </form>
        )}
      </section>

      <section className="content-panel">
        <h2>Course Allocation and Enrolment</h2>
        <p>
          Assign lecturers and add students to courses. Each course supports a
          maximum of 40 students.
        </p>

        {courses.length === 0 ? (
          <p className="empty-state">No courses have been created yet.</p>
        ) : (
          <div className="course-list">
            {courses.map((course) => {
              const courseStudents = getCourseStudents(course.id);
              const enrolledIds = courseStudents.map((item) => item.student.id);
              const availableStudents = students.filter(
                (student) => !enrolledIds.includes(student.id),
              );

              return (
                <article className="feature-card" key={course.id}>
                  <h2>{getCourseName(course)}</h2>
                  <p>Course code: {getCourseCode(course)}</p>
                  <p>Lecturer: {getLecturerName(course)}</p>
                  <p>Enrolled students: {courseStudents.length} / 40</p>

                  <label htmlFor={`lecturer-${course.id}`}>
                    Change or assign lecturer
                  </label>
                  <select
                    id={`lecturer-${course.id}`}
                    className="feature-search"
                    value={
                      lecturerSelections[course.id] ?? course.lecturerId ?? ""
                    }
                    onChange={(event) =>
                      setLecturerSelections((previous) => ({
                        ...previous,
                        [course.id]: event.target.value,
                      }))
                    }
                  >
                    <option value="">Select a lecturer</option>
                    {lecturers.map((lecturer) => (
                      <option key={lecturer.id} value={lecturer.id}>
                        {lecturer.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => handleAssignLecturer(course.id)}
                    disabled={lecturers.length === 0}
                  >
                    Save Lecturer
                  </button>

                  <div className="content-panel">
                    <h3>Add a Student</h3>

                    {courseStudents.length >= 40 ? (
                      <p className="empty-state">
                        This course has reached its 40-student limit.
                      </p>
                    ) : availableStudents.length === 0 ? (
                      <p className="empty-state">
                        There are no available students to add.
                      </p>
                    ) : (
                      <>
                        <label htmlFor={`student-${course.id}`}>
                          Select student
                        </label>
                        <select
                          id={`student-${course.id}`}
                          className="feature-search"
                          value={studentSelections[course.id] || ""}
                          onChange={(event) =>
                            setStudentSelections((previous) => ({
                              ...previous,
                              [course.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Select a student</option>
                          {availableStudents.map((student) => (
                            <option key={student.id} value={student.id}>
                              {student.name} (
                              {student.studentId || student.email})
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => handleAddStudent(course.id)}
                        >
                          Add Student to Course
                        </button>
                      </>
                    )}
                  </div>

                  <h3>Enrolled Students</h3>

                  {courseStudents.length === 0 ? (
                    <p className="empty-state">
                      No students are enrolled in this course.
                    </p>
                  ) : (
                    <div className="course-list">
                      {courseStudents.map((item) => (
                        <article
                          className="course-row"
                          key={item.id}
                        >
                          <div>
                            <strong>{item.student.name}</strong>
                            <p>
                              Student ID:{" "}
                              {item.student.studentId || "Not provided"}
                            </p>
                            <p>{item.student.email}</p>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveStudent(course.id, item.student.id)
                            }
                          >
                            Remove
                          </button>
                        </article>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="content-panel">
        <h2>User Management</h2>
        <p>Search registered accounts and manage their access to NileEdu.</p>

        <label htmlFor="admin-user-search">Search users</label>
        <input
          id="admin-user-search"
          className="feature-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, email, ID or role..."
        />

        {visibleUsers.length === 0 ? (
          <p className="empty-state">No matching users found.</p>
        ) : (
          <div className="feature-list">
            {visibleUsers.map((user) => (
              <article className="feature-card task-card" key={user.id}>
                <div>
                  <h2>{user.name || "Unnamed user"}</h2>
                  <p>{user.role}</p>
                  <p>{user.email || "No email provided"}</p>

                  {(user.studentId || user.staffId) && (
                    <p>ID: {user.studentId || user.staffId}</p>
                  )}

                  <p>Status: {getUserStatus(user)}</p>
                </div>

                {user.backendProfileId && user.backendProfileId !== currentUser?.backendProfileId && user.approved !== false && (
                  <button
                    type="button"
                    onClick={() => handleToggleActive(user.id)}
                  >
                    {user.active === false ? "Activate" : "Deactivate"}
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      <p className="feature-note">
        User registration, authentication and account approvals are managed
        by the Django backend. Academic records remain in the existing
        browser-based store.
      </p>
    </div>
  );
}
