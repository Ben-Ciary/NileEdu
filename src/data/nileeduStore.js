import { useSyncExternalStore } from "react";
import { submitChangeRequest } from "../services/academicApi";
import { reviewChangeRequest } from "../services/academicApi";
import {
  createCourse as createCourseApi,
  updateCourse as updateCourseApi,
  deleteCourse as deleteCourseApi,
  createEnrollment as createEnrollmentApi,
  removeEnrollment as removeEnrollmentApi,
  createAssignment as createAssignmentApi,
  updateAssignment as updateAssignmentApi,
  deleteAssignment as deleteAssignmentApi,
  createSubmission as createSubmissionApi,
  createGrade as createGradeApi,
  publishGrade as publishGradeApi,
  createAnnouncement as createAnnouncementApi,
  updateAnnouncement as updateAnnouncementApi,
  deleteAnnouncement as deleteAnnouncementApi,
  getCourses,
  getEnrollments,
  getAssignments,
  getSubmissions,
  getGrades,
  getAnnouncements,
  getChangeRequests as getChangeRequestsApi,
} from "../services/academicApi";

const STORAGE_KEY = "nileedu_demo_data";

const emptyData = {
  users: [],
  courses: [],
  enrollments: [],
  assignments: [],
  submissions: [],
  grades: [],
  announcements: [],
  changeRequests: [],
};

function makeId() {
  return crypto.randomUUID();
}

function now() {
  return new Date().toISOString();
}

function cleanEmail(email) {
  return String(email || "")
    .trim()
    .toLowerCase();
}

function cleanText(value) {
  return String(value || "").trim();
}

function publicUser(user) {
  if (!user) return null;

  const { password, ...safeUser } = user;
  return safeUser;
}

function loadData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) return { ...emptyData };

    const parsed = JSON.parse(saved);

    return {
      ...emptyData,
      ...parsed,
      users: Array.isArray(parsed.users) ? parsed.users : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      enrollments: Array.isArray(parsed.enrollments) ? parsed.enrollments : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      grades: Array.isArray(parsed.grades) ? parsed.grades : [],
      announcements: Array.isArray(parsed.announcements)
        ? parsed.announcements
        : [],
      changeRequests: Array.isArray(parsed.changeRequests)
        ? parsed.changeRequests
        : [],
    };
  } catch (error) {
    console.error("Could not read NileEdu data:", error);
    return { ...emptyData };
  }
}

let data = loadData();
let lastSavedData = data;
const listeners = new Set();

function refreshData() {
  data = loadData();
  lastSavedData = data;
}

function notify() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    lastSavedData = data;
  } catch (error) {
    console.error("Could not save NileEdu data:", error);
    data = lastSavedData;
    return false;
  }

  listeners.forEach((listener) => listener());
  return true;
}

function subscribe(listener) {
  listeners.add(listener);

  function handleStorage(event) {
    if (event.key === STORAGE_KEY) {
      refreshData();
      listener();
    }
  }

  window.addEventListener("storage", handleStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function getSnapshot() {
  return data;
}

export function useNileEduData() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

function findUser(userId) {
  return data.users.find((user) => user.id === userId);
}

function findCourse(courseId) {
  return data.courses.find((course) => course.id === courseId);
}

function getActiveAccount(user) {
  if (!user?.id) return null;

  const storedUser = findUser(user.id);
  if (!storedUser || storedUser.active === false) return null;

  if (storedUser.approved === false) {
    return null;
  }

  return storedUser;
}

function isAuthorizedAdministrator(administrator) {
  return getActiveAccount(administrator)?.role === "Administrator";
}

function isAuthorizedCreator(creator) {
  return ["Lecturer", "Administrator"].includes(
    getActiveAccount(creator)?.role,
  );
}

function canManageCourse(course, user) {
  const storedUser = getActiveAccount(user);
  if (!course || !storedUser) return false;

  if (storedUser.role === "Administrator") return true;

  return (
    storedUser.role === "Lecturer" &&
    course.lecturerId === storedUser.id
  );
}

// --------------------------------------------------
// STUDENT REGISTRATION
// --------------------------------------------------

export function registerStudent({ name, studentId, email, password }) {
  refreshData();

  const cleanName = cleanText(name);
  const cleanId = cleanText(studentId);
  const cleanUserEmail = cleanEmail(email);

  if (!cleanName || !cleanId || !cleanUserEmail || !password) {
    return {
      ok: false,
      message: "Please complete every field.",
    };
  }

  if (String(password).length < 6) {
    return {
      ok: false,
      message: "Use a password with at least 6 characters.",
    };
  }

  if (data.users.some((user) => cleanEmail(user.email) === cleanUserEmail)) {
    return {
      ok: false,
      message: "An account with this email already exists.",
    };
  }

  if (
    data.users.some(
      (user) =>
        cleanText(user.studentId).toLowerCase() === cleanId.toLowerCase(),
    )
  ) {
    return {
      ok: false,
      message: "This student ID is already registered.",
    };
  }

  const user = {
    id: makeId(),
    name: cleanName,
    studentId: cleanId,
    email: cleanUserEmail,
    password,
    role: "Student",
    active: true,
    approved: false,
    status: "Pending",
    createdAt: now(),
  };

  data = {
    ...data,
    users: [...data.users, user],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save your account. Please try again.",
    };
  }

  return {
    ok: true,
    user: publicUser(user),
    message: "Your student account has been created successfully.",
  };
}

// --------------------------------------------------
// LECTURER REGISTRATION
// --------------------------------------------------

export function registerLecturer({ name, staffId, email, password }) {
  refreshData();

  const cleanName = cleanText(name);
  const cleanStaffId = cleanText(staffId);
  const cleanUserEmail = cleanEmail(email);

  if (!cleanName || !cleanStaffId || !cleanUserEmail || !password) {
    return {
      ok: false,
      message: "Please complete every field.",
    };
  }

  if (String(password).length < 8) {
    return {
      ok: false,
      message: "Use a password with at least 8 characters.",
    };
  }

  if (data.users.some((user) => cleanEmail(user.email) === cleanUserEmail)) {
    return {
      ok: false,
      message: "An account with this email already exists.",
    };
  }

  if (
    data.users.some(
      (user) =>
        cleanText(user.staffId).toLowerCase() === cleanStaffId.toLowerCase(),
    )
  ) {
    return {
      ok: false,
      message: "This staff ID is already registered.",
    };
  }

  const user = {
    id: makeId(),
    name: cleanName,
    staffId: cleanStaffId,
    email: cleanUserEmail,
    password,
    role: "Lecturer",
    active: true,
    approved: false,
    status: "Pending",
    createdAt: now(),
  };

  data = {
    ...data,
    users: [...data.users, user],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save your account. Please try again.",
    };
  }

  return {
    ok: true,
    user: publicUser(user),
    message:
      "Registration successful. Your account is awaiting administrator approval.",
  };
}

// --------------------------------------------------
// LOGIN FOR ALL ACCOUNT ROLES
// --------------------------------------------------

export function loginStudent(email, password) {
  return loginAccount(email, password, "Student");
}

export function loginAccount(email, password, expectedRole) {
  refreshData();

  const cleanUserEmail = cleanEmail(email);

  const user = data.users.find(
    (item) =>
      cleanEmail(item.email) === cleanUserEmail &&
      item.password === password &&
      item.role === expectedRole,
  );

  if (!user) {
    return {
      ok: false,
      message:
        "Email or password is incorrect. Check your details and selected account role.",
    };
  }

  if (user.active === false) {
    return {
      ok: false,
      message: "Your account has been deactivated. Contact the administrator.",
    };
  }

  if (user.approved === false) {
    return {
      ok: false,
      message: "Your account is awaiting administrator approval.",
    };
  }

  return {
    ok: true,
    user: publicUser(user),
  };
}

// --------------------------------------------------
// CREATE FIRST ADMINISTRATOR
// --------------------------------------------------

export function createFirstAdministrator({ name, email, password }) {
  refreshData();

  const cleanName = cleanText(name);
  const cleanUserEmail = cleanEmail(email);

  if (!cleanName || !cleanUserEmail || !password) {
    return { ok: false, message: "Complete all fields." };
  }

  if (String(password).length < 8) {
    return {
      ok: false,
      message: "Use a password with at least 8 characters.",
    };
  }

  const approvedAdminExists = data.users.some(
    (user) =>
      user.role === "Administrator" &&
      user.active !== false &&
      user.approved !== false,
  );

  if (approvedAdminExists) {
    return {
      ok: false,
      message:
        "An approved administrator already exists. Additional administrator accounts require approval.",
    };
  }

  const existingPendingAdmin = data.users.find(
    (user) =>
      user.role === "Administrator" &&
      user.approved === false &&
      cleanEmail(user.email) === cleanUserEmail,
  );

  if (existingPendingAdmin) {
    if (existingPendingAdmin.password !== password) {
      return {
        ok: false,
        message:
          "The password does not match the existing pending administrator account.",
      };
    }

    const updatedAdmin = {
      ...existingPendingAdmin,
      name: cleanName,
      active: true,
      approved: true,
      status: "Approved",
    };

    data = {
      ...data,
      users: data.users.map((user) =>
        user.id === existingPendingAdmin.id ? updatedAdmin : user,
      ),
    };

    if (!notify()) {
      return {
        ok: false,
        message: "Could not activate the administrator account.",
      };
    }

    return {
      ok: true,
      user: publicUser(updatedAdmin),
      message: "Your existing administrator account is now approved.",
    };
  }

  const pendingAdminExists = data.users.some(
    (user) =>
      user.role === "Administrator" && user.approved === false,
  );

  if (pendingAdminExists) {
    return {
      ok: false,
      message:
        "A pending administrator account already exists. Use the email and password belonging to that account to activate it.",
    };
  }

  if (data.users.some((user) => cleanEmail(user.email) === cleanUserEmail)) {
    return {
      ok: false,
      message: "An account already uses this email.",
    };
  }

  const user = {
    id: makeId(),
    name: cleanName,
    email: cleanUserEmail,
    password,
    role: "Administrator",
    active: true,
    approved: true,
    status: "Approved",
    createdAt: now(),
  };

  data = {
    ...data,
    users: [...data.users, user],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the administrator account.",
    };
  }

  return {
    ok: true,
    user: publicUser(user),
    message: "Administrator account created successfully.",
  };
}

// --------------------------------------------------
// ADDITIONAL ADMINISTRATOR REGISTRATION
// --------------------------------------------------

export function registerAdministrator({ name, email, password }) {
  refreshData();

  const cleanName = cleanText(name);
  const cleanUserEmail = cleanEmail(email);

  if (!cleanName || !cleanUserEmail || !password) {
    return {
      ok: false,
      message: "Complete all fields.",
    };
  }

  if (String(password).length < 8) {
    return {
      ok: false,
      message: "Use a password with at least 8 characters.",
    };
  }

  if (data.users.some((user) => cleanEmail(user.email) === cleanUserEmail)) {
    return {
      ok: false,
      message: "An account already uses this email.",
    };
  }

  const user = {
    id: makeId(),
    name: cleanName,
    email: cleanUserEmail,
    password,
    role: "Administrator",
    active: true,
    approved: false,
    status: "Pending",
    createdAt: now(),
  };

  data = {
    ...data,
    users: [...data.users, user],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the account.",
    };
  }

  return {
    ok: true,
    user: publicUser(user),
    message: "Administrator registration submitted for approval.",
  };
}


// --------------------------------------------------
// ADMINISTRATOR CHANGE APPROVAL SYSTEM
// --------------------------------------------------

function createChangeRequest({
  requester,
  targetType,
  targetId,
  action,
  changes = {},
  description,
}) {
  const activeRequester = getActiveAccount(requester);

  if (
    !activeRequester ||
    !["Student", "Lecturer"].includes(activeRequester.role)
  ) {
    return {
      ok: false,
      message: "Only active students and lecturers can submit change requests.",
    };
  }

  const request = {
    id: makeId(),
    requesterId: activeRequester.id,
    requesterName: activeRequester.name,
    requesterRole: activeRequester.role,
    targetType,
    targetId,
    action,
    changes,
    description: cleanText(description) || "Requested changes",
    status: "Pending",
    requestedAt: now(),
    reviewedBy: null,
    reviewedAt: null,
    reviewNote: "",
  };

  data = {
    ...data,
    changeRequests: [...(data.changeRequests || []), request],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not submit your change request.",
    };
  }

  submitChangeRequest({
    id: request.id,
    targetType,
    targetId,
    action,
    changes,
    description: request.description,
  }).then((result) => {
    if (!result.ok) {
      console.error("Backend change-request submission failed:", result.message);
    }
  });

  return {
    ok: true,
    request,
    pending: true,
    message: "Your changes have been submitted for administrator approval.",
  };
}

export function getChangeRequests(administrator, status = "Pending") {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return [];
  }

  return data.changeRequests.filter(
    (request) => !status || request.status === status
  );
}

export function getMyChangeRequests(user) {
  refreshData();

  const activeUser = getActiveAccount(user);
  if (!activeUser) return [];

  return data.changeRequests.filter(
    (request) => request.requesterId === activeUser.id
  );
}

function applyApprovedChange(request) {
  const { targetType, targetId, action, changes } = request;

  if (targetType === "User" && action === "Update") {
    const target = findUser(targetId);
    if (!target) return false;

    data.users = data.users.map((user) =>
      user.id === targetId ? { ...user, ...changes } : user
    );
    return true;
  }

  if (targetType === "Course" && action === "Create") {
    const courseName = cleanText(changes?.courseName);
    const courseCode = cleanText(changes?.courseCode).toUpperCase();

    if (!courseName || !courseCode) return false;

    if (
      data.courses.some(
        (course) =>
          cleanText(course.courseCode).toUpperCase() === courseCode
      )
    ) {
      return false;
    }

    const newCourse = {
      id: makeId(),
      courseName,
      courseCode,
      description: cleanText(changes.description),
      lecturerId: null,
      lecturerName: "",
      createdBy: request.requesterId || null,
      published: changes.published !== false,
      createdAt: now(),
    };

    data.courses = [...data.courses, newCourse];
    return true;
  }

  if (targetType === "Course" && action === "Update") {
    const target = findCourse(targetId);
    if (!target) return false;

    const updated = { ...target, ...changes, id: target.id };

    if (
      changes.courseCode &&
      data.courses.some(
        (course) =>
          course.id !== targetId &&
          cleanText(course.courseCode).toUpperCase() ===
            cleanText(changes.courseCode).toUpperCase()
      )
    ) {
      return false;
    }

    data.courses = data.courses.map((course) =>
      course.id === targetId ? updated : course
    );
    return true;
  }

  if (targetType === "Assignment" && action === "Update") {
    const target = data.assignments.find((item) => item.id === targetId);
    if (!target) return false;

    const updated = { ...target, ...changes, id: target.id };

    if (changes.title !== undefined) {
      updated.title = cleanText(changes.title);
      if (!updated.title) return false;
    }

    if (changes.published !== undefined) {
      updated.status = changes.published ? "Published" : "Draft";
    }

    data.assignments = data.assignments.map((item) =>
      item.id === targetId ? updated : item
    );
    return true;
  }

  if (targetType === "Announcement" && action === "Update") {
    const target = data.announcements.find((item) => item.id === targetId);
    if (!target) return false;

    const updated = { ...target, ...changes, id: target.id };

    if (changes.title !== undefined) {
      updated.title = cleanText(changes.title);
      if (!updated.title) return false;
    }

    if (changes.message !== undefined) {
      updated.message = cleanText(changes.message);
      if (!updated.message) return false;
    }

    data.announcements = data.announcements.map((item) =>
      item.id === targetId ? updated : item
    );
    return true;
  }

  if (targetType === "Announcement" && action === "Delete") {
    if (!data.announcements.some((item) => item.id === targetId)) {
      return false;
    }

    data.announcements = data.announcements.filter(
      (item) => item.id !== targetId
    );
    return true;
  }

  if (targetType === "Assignment" && action === "Delete") {
    if (!data.assignments.some((item) => item.id === targetId)) {
      return false;
    }

    data.assignments = data.assignments.filter(
      (item) => item.id !== targetId
    );
    data.submissions = data.submissions.filter(
      (item) => item.assignmentId !== targetId
    );
    data.grades = data.grades.filter(
      (item) => item.assignmentId !== targetId
    );
    return true;
  }

  if (targetType === "Course" && action === "Delete") {
    const course = findCourse(targetId);
    if (!course) return false;

    data.courses = data.courses.filter((item) => item.id !== targetId);
    data.enrollments = data.enrollments.filter(
      (item) => item.courseId !== targetId
    );
    data.assignments = data.assignments.filter(
      (item) => item.courseId !== targetId
    );
    data.submissions = data.submissions.filter(
      (item) => item.courseId !== targetId
    );
    data.grades = data.grades.filter(
      (item) => item.courseId !== targetId
    );
    data.announcements = data.announcements.filter(
      (item) => item.courseId !== targetId
    );
    return true;
  }

  return false;
}

export function approveChangeRequest(requestId, administrator, reviewNote = "") {
  refreshData();

  const admin = getActiveAccount(administrator);

  if (admin?.role !== "Administrator") {
    return {
      ok: false,
      message: "Only an approved administrator can approve changes.",
    };
  }

  const request = (data.changeRequests || []).find(
    (item) => item.id === requestId
  );

  if (!request || request.status !== "Pending") {
    return {
      ok: false,
      message: "Pending change request not found.",
    };
  }

  if (!applyApprovedChange(request)) {
    return {
      ok: false,
      message: "The requested change could not be applied. Check the record and try again.",
    };
  }

  data.changeRequests = data.changeRequests.map((item) =>
    item.id === requestId
      ? {
          ...item,
          status: "Approved",
          reviewedBy: admin.id,
          reviewerName: admin.name,
          reviewedAt: now(),
          reviewNote: cleanText(reviewNote),
        }
      : item
  );

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the approval.",
    };
  }

  reviewChangeRequest({
    request_id: request.backendId || request.id,
    action: "approve",
    review_note: cleanText(reviewNote),
  }).then((result) => {
    if (!result.ok) {
      console.error("Backend approval failed:", result.message);
    }
  });

  return {
    ok: true,
    message: "Change request approved and applied successfully.",
  };
}

export function rejectChangeRequest(requestId, administrator, reviewNote = "") {
  refreshData();

  const admin = getActiveAccount(administrator);

  if (admin?.role !== "Administrator") {
    return {
      ok: false,
      message: "Only an approved administrator can reject changes.",
    };
  }

  const request = (data.changeRequests || []).find(
    (item) => item.id === requestId
  );

  if (!request || request.status !== "Pending") {
    return {
      ok: false,
      message: "Pending change request not found.",
    };
  }

  data.changeRequests = data.changeRequests.map((item) =>
    item.id === requestId
      ? {
          ...item,
          status: "Rejected",
          reviewedBy: admin.id,
          reviewerName: admin.name,
          reviewedAt: now(),
          reviewNote: cleanText(reviewNote),
        }
      : item
  );

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the rejection.",
    };
  }

  reviewChangeRequest({
    request_id: request.backendId || request.id,
    action: "reject",
    review_note: cleanText(reviewNote),
  }).then((result) => {
    if (!result.ok) {
      console.error("Backend rejection failed:", result.message);
    }
  });

  return {
    ok: true,
    message: "Change request rejected. The original information remains unchanged.",
  };
}

// --------------------------------------------------
// USER INFORMATION AND ACCOUNT MANAGEMENT
// --------------------------------------------------

export function getPublicUser(userId) {
  refreshData();

  return publicUser(findUser(userId));
}


function findMatchingBackendUser(users, backendUser) {
  const profileId = backendUser.profile_id || backendUser.profileId;
  const role = backendUser.role;
  const email = cleanEmail(backendUser.email);

  const byProfileId = profileId
    ? users.filter((user) => user.backendProfileId === profileId)
    : [];

  if (byProfileId.length === 1) return byProfileId[0];
  if (byProfileId.length > 1) return null;

  const backendStudentId = backendUser.student_id || "";
  const backendStaffId = backendUser.staff_id || "";

  const matches = users.filter((user) => {
    if (user.role !== role || cleanEmail(user.email) !== email) {
      return false;
    }

    if (role === "Student") {
      return user.studentId === backendStudentId;
    }

    if (role === "Lecturer") {
      return user.staffId === backendStaffId;
    }

    return role === "Administrator";
  });

  return matches.length === 1 ? matches[0] : null;
}

function mergeBackendUser(users, backendUser) {
  const existingUser = findMatchingBackendUser(users, backendUser);
  const profileId = backendUser.profile_id || backendUser.profileId;

  const { password: storedPassword, ...safeExistingUser } =
    existingUser || {};

  const updatedUser = {
    ...safeExistingUser,
    id: existingUser?.id || makeId(),
    backendUserId: backendUser.id,
    backendProfileId: profileId,
    name: cleanText(backendUser.name),
    email: cleanEmail(backendUser.email),
    role: backendUser.role,
    studentId: backendUser.student_id || "",
    staffId: backendUser.staff_id || "",
    approved: backendUser.approved === true,
    active: backendUser.active !== false,
    status: backendUser.status || "Pending",
  };

  return updatedUser;
}

export function syncBackendUser(backendUser) {
  if (!backendUser?.id || !backendUser?.email || !backendUser?.role) {
    return null;
  }

  refreshData();

  const updatedUser = mergeBackendUser(data.users, backendUser);

  data = {
    ...data,
    users: [
      ...data.users.filter((user) => user.id !== updatedUser.id),
      updatedUser,
    ],
  };

  if (!notify()) return null;

  return publicUser(updatedUser);
}

export function syncBackendAccounts(accounts = []) {
  if (!Array.isArray(accounts)) return false;

  refreshData();

  let updatedUsers = [...data.users];

  for (const backendUser of accounts) {
    if (!backendUser?.id || !backendUser?.email || !backendUser?.role) {
      continue;
    }

    const updatedUser = mergeBackendUser(updatedUsers, backendUser);

    updatedUsers = [
      ...updatedUsers.filter((user) => user.id !== updatedUser.id),
      updatedUser,
    ];
  }

  data = {
    ...data,
    users: updatedUsers,
  };

  return notify();
}

export function updateUser(userId, updates = {}) {
  refreshData();

  const existingUser = findUser(userId);

  if (!existingUser) {
    return { ok: false, message: "User account not found." };
  }

  const safeUpdates = {};

  if (updates.name !== undefined) {
    const name = cleanText(updates.name);
    if (!name) return { ok: false, message: "Name cannot be empty." };
    safeUpdates.name = name;
  }

  if (updates.email !== undefined) {
    const email = cleanEmail(updates.email);
    if (!email) return { ok: false, message: "Email address cannot be empty." };

    if (
      data.users.some(
        (user) => user.id !== userId && cleanEmail(user.email) === email,
      )
    ) {
      return { ok: false, message: "Another account already uses this email." };
    }

    safeUpdates.email = email;
  }

  if (updates.preferences !== undefined) {
    safeUpdates.preferences = {
      ...(existingUser.preferences || {}),
      announcementNotifications:
        updates.preferences?.announcementNotifications !== false,
    };
  }

  if (Object.keys(safeUpdates).length === 0) {
    return {
      ok: false,
      message: "There are no valid profile changes to save.",
    };
  }

  // Student and Lecturer profile changes require Administrator approval.
  if (["Student", "Lecturer"].includes(existingUser.role)) {
    return createChangeRequest({
      requester: existingUser,
      targetType: "User",
      targetId: userId,
      action: "Update",
      changes: safeUpdates,
      description: "Profile and settings update",
    });
  }

  // Administrator changes are applied immediately.
  const updatedUser = { ...existingUser, ...safeUpdates };

  data = {
    ...data,
    users: data.users.map((user) => (user.id === userId ? updatedUser : user)),
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not update the user. Please try again.",
    };
  }

  return {
    ok: true,
    user: publicUser(updatedUser),
    message: "Profile updated successfully.",
  };
}

export function updateProfile(userId, updates) {
  return updateUser(userId, updates);
}

export function approveUser(userId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message: "Only an active, approved administrator can approve accounts.",
    };
  }

  const user = findUser(userId);

  if (!user) {
    return { ok: false, message: "User account not found." };
  }

  if (!["Student", "Lecturer", "Administrator"].includes(user.role)) {
    return {
      ok: false,
      message: "This account does not require approval.",
    };
  }

  data = {
    ...data,
    users: data.users.map((item) =>
      item.id === userId
        ? { ...item, active: true, approved: true, status: "Approved" }
        : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not approve this account." };
  }

  return { ok: true, message: "Account approved successfully." };
}

export function rejectUser(userId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message: "Only an active, approved administrator can reject accounts.",
    };
  }

  const user = findUser(userId);

  if (!user) {
    return { ok: false, message: "User account not found." };
  }

  if (!["Student", "Lecturer", "Administrator"].includes(user.role)) {
    return { ok: false, message: "This account cannot be rejected." };
  }

  data = {
    ...data,
    users: data.users.map((item) =>
      item.id === userId
        ? { ...item, active: false, approved: false, status: "Rejected" }
        : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not reject this account." };
  }

  return { ok: true, message: "Account rejected successfully." };
}

export function toggleUserActive(userId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message:
        "Only an active, approved administrator can change account status.",
    };
  }

  const user = findUser(userId);

  if (!user) {
    return { ok: false, message: "User account not found." };
  }

  if (user.id === administrator.id) {
    return {
      ok: false,
      message: "You cannot deactivate your own account.",
    };
  }

  const updatedActive = user.active === false;

  data = {
    ...data,
    users: data.users.map((item) =>
      item.id === userId ? { ...item, active: updatedActive } : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not change account status." };
  }

  return {
    ok: true,
    message: updatedActive ? "Account activated." : "Account deactivated.",
  };
}

// --------------------------------------------------
// COURSE MANAGEMENT
// --------------------------------------------------

function saveBackendId(collection, localId, backendId) {
  if (!backendId) return;

  refreshData();
  data = {
    ...data,
    [collection]: data[collection].map((item) =>
      item.id === localId ? { ...item, backendId } : item
    ),
  };
  notify();
}

export function addCourse(course, creator) {
  refreshData();

  const courseName = cleanText(course?.courseName);
  const courseCode = cleanText(course?.courseCode).toUpperCase();

  if (!courseName || !courseCode) {
    return { ok: false, message: "Enter the course name and course code." };
  }

  if (!isAuthorizedCreator(creator)) {
    return {
      ok: false,
      message: "Only an active, approved lecturer or administrator can create courses.",
    };
  }

  if (data.courses.some(
    (item) => cleanText(item.courseCode).toUpperCase() === courseCode
  )) {
    return { ok: false, message: "That course code already exists." };
  }

  if (creator.role === "Lecturer") {
    return createChangeRequest({
      requester: creator,
      targetType: "Course",
      targetId: null,
      action: "Create",
      changes: {
        courseName,
        courseCode,
        description: cleanText(course?.description),
        published: course?.published !== false,
      },
      description: `Create course: ${courseName} (${courseCode})`,
    });
  }

  if (creator.role !== "Administrator") {
    return { ok: false, message: "Only administrators can create courses immediately." };
  }

  const newCourse = {
    ...course,
    id: makeId(),
    courseName,
    courseCode,
    lecturerId: course.lecturerId || null,
    lecturerName: course.lecturerName || "",
    createdBy: creator.id || null,
    published: course.published !== false,
    createdAt: now(),
  };

  data = {
    ...data,
    courses: [...data.courses, newCourse],
  };

  if (!notify()) {
    return { ok: false, message: "Could not save the course." };
  }

  if (creator.backendUserId) {
    createCourseApi({
      course_name: courseName,
      course_code: courseCode,
      description: cleanText(course?.description),
      published: course?.published !== false,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend course creation failed:", result.message);
        return;
      }

      saveBackendId("courses", newCourse.id, result.data?.id);

      // Assign the lecturer after creation, if one was selected.
      const lecturer = course.lecturerId ? findUser(course.lecturerId) : null;
      if (lecturer?.backendUserId && result.data?.id) {
        updateCourseApi({
          id: result.data.id,
          lecturer: lecturer.backendUserId,
        }).then((updateResult) => {
          if (!updateResult.ok) {
            console.error("Backend lecturer assignment failed:", updateResult.message);
          }
        });
      }
    });
  }

  return {
    ok: true,
    course: newCourse,
    message: "Course created successfully.",
  };
}

export function updateCourse(courseId, updates, user) {
  refreshData();

  const course = findCourse(courseId);

  if (!course) {
    return { ok: false, message: "Course not found." };
  }

  if (!canManageCourse(course, user)) {
    return {
      ok: false,
      message: "You do not have permission to manage this course.",
    };
  }

  const updatedCourse = {
    ...course,
    ...updates,
    id: course.id,
    lecturerId: course.lecturerId,
    createdBy: course.createdBy,
  };

  if (updates.courseCode !== undefined) {
    updatedCourse.courseCode = cleanText(updates.courseCode).toUpperCase();

    if (
      data.courses.some(
        (item) =>
          item.id !== courseId &&
          cleanText(item.courseCode).toUpperCase() === updatedCourse.courseCode,
      )
    ) {
      return { ok: false, message: "That course code is already in use." };
    }
  }

  const activeUser = getActiveAccount(user);

  if (activeUser?.role === "Lecturer") {
    const requestedChanges = { ...updates };
    delete requestedChanges.id;
    delete requestedChanges.lecturerId;
    delete requestedChanges.createdBy;

    if (requestedChanges.courseCode !== undefined) {
      requestedChanges.courseCode = updatedCourse.courseCode;
    }

    return createChangeRequest({
      requester: activeUser,
      targetType: "Course",
      targetId: courseId,
      action: "Update",
      changes: requestedChanges,
      description: `Update course ${course.courseCode}`,
    });
  }

  data = {
    ...data,
    courses: data.courses.map((item) =>
      item.id === courseId ? updatedCourse : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not update the course." };
  }

  if (course.backendId && user?.backendUserId) {
    const payload = {
      id: course.backendId,
      ...(updates.courseName !== undefined && { course_name: updates.courseName }),
      ...(updates.courseCode !== undefined && { course_code: updatedCourse.courseCode }),
      ...(updates.description !== undefined && { description: updates.description }),
      ...(updates.published !== undefined && { published: updates.published }),
    };

    if (updates.lecturerId !== undefined) {
      const lecturer = updates.lecturerId ? findUser(updates.lecturerId) : null;
      payload.lecturer = lecturer?.backendUserId || null;
    }

    updateCourseApi(payload).then((result) => {
      if (!result.ok) console.error("Backend course update failed:", result.message);
    });
  }

  return {
    ok: true,
    course: updatedCourse,
    message: "Course updated successfully.",
  };
}

export function deleteCourse(courseId, user) {
  refreshData();

  const course = findCourse(courseId);

  if (!course) {
    return { ok: false, message: "Course not found." };
  }

  if (!canManageCourse(course, user)) {
    return {
      ok: false,
      message: "You do not have permission to delete this course.",
    };
  }

  const activeUser = getActiveAccount(user);

  if (activeUser?.role === "Lecturer") {
    return createChangeRequest({
      requester: activeUser,
      targetType: "Course",
      targetId: courseId,
      action: "Delete",
      changes: {},
      description: `Delete course ${course.courseCode}`,
    });
  }

  data = {
    ...data,
    courses: data.courses.filter((item) => item.id !== courseId),
    enrollments: data.enrollments.filter((item) => item.courseId !== courseId),
    assignments: data.assignments.filter(
      (item) =>
        item.courseId !== courseId && item.courseCode !== course.courseCode,
    ),
    submissions: data.submissions.filter(
      (item) =>
        item.courseId !== courseId && item.courseCode !== course.courseCode,
    ),
    grades: data.grades.filter(
      (item) =>
        item.courseId !== courseId && item.courseCode !== course.courseCode,
    ),
    announcements: data.announcements.filter(
      (item) =>
        item.courseId !== courseId && item.courseCode !== course.courseCode,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not delete the course." };
  }

  if (course.backendId) {
    deleteCourseApi(course.backendId).then((result) => {
      if (!result.ok) console.error("Backend course deletion failed:", result.message);
    });
  }

  return {
    ok: true,
    message: "Course and its related records have been deleted.",
  };
}

// --------------------------------------------------
// STUDENT ENROLMENT
// --------------------------------------------------

export function enrollStudent(courseId, student) {
  refreshData();

  if (!student?.id || student.role !== "Student") {
    return {
      ok: false,
      message: "Please sign in with a student account.",
    };
  }

  const registeredStudent = getActiveAccount(student);

  if (!registeredStudent || registeredStudent.role !== "Student") {
    return {
      ok: false,
      message: "Your student account is not active.",
    };
  }

  const course = findCourse(courseId);

  if (!course || course.published === false) {
    return {
      ok: false,
      message: "This course is not available for enrolment.",
    };
  }

  const alreadyEnrolled = data.enrollments.some(
    (item) => item.courseId === courseId && item.studentId === student.id,
  );

  if (alreadyEnrolled) {
    return {
      ok: false,
      message: "You are already enrolled in this course.",
    };
  }

  const enrolledCount = data.enrollments.filter(
    (item) => item.courseId === courseId,
  ).length;

  if (enrolledCount >= 40) {
    return {
      ok: false,
      message: "This course has reached its limit of 40 students.",
    };
  }

  const enrollment = {
    id: makeId(),
    courseId,
    studentId: student.id,
    enrolledAt: now(),
  };

  data = {
    ...data,
    enrollments: [...data.enrollments, enrollment],
  };

  if (!notify()) {
    return { ok: false, message: "Could not save your enrolment." };
  }

  if (course.backendId && registeredStudent.backendUserId) {
    createEnrollmentApi({ course: course.backendId }).then((result) => {
      if (!result.ok) {
        console.error("Backend student enrolment failed:", result.message);
        return;
      }
      saveBackendId("enrollments", enrollment.id, result.data?.id);
    });
  }

  return {
    ok: true,
    enrollment,
    message: "You have enrolled successfully.",
  };
}

// --------------------------------------------------
// ASSIGNMENT MANAGEMENT
// --------------------------------------------------

export function addAssignment(assignment, creator) {
  refreshData();

  const title = cleanText(assignment?.title);
  const course = assignment?.courseId
    ? findCourse(assignment.courseId)
    : data.courses.find(
        (item) =>
          cleanText(item.courseCode).toUpperCase() ===
          cleanText(assignment?.courseCode).toUpperCase(),
      );

  if (!title || !course) {
    return {
      ok: false,
      message: "Enter an assignment title and select a valid course.",
    };
  }

  if (!creator || !canManageCourse(course, creator)) {
    return {
      ok: false,
      message:
        "Only the course lecturer or an administrator can create assignments.",
    };
  }

  const { file, ...assignmentDetails } = assignment;

  const newAssignment = {
    ...assignmentDetails,
    id: makeId(),
    courseId: course.id,
    courseCode: course.courseCode,
    title,
    lecturerId: creator?.id || assignment.lecturerId || course.lecturerId,
    createdBy: creator?.id || assignment.createdBy || null,
    published: assignment.published !== false,
    status: assignment.published === false ? "Draft" : "Published",
    createdAt: now(),
  };

  data = {
    ...data,
    assignments: [...data.assignments, newAssignment],
  };

  if (!notify()) {
    return { ok: false, message: "Could not save the assignment." };
  }

  if (course.backendId && creator?.backendUserId) {
    const payload = {
      course: course.backendId,
      title: newAssignment.title,
      instructions: newAssignment.instructions || "",
      deadline: newAssignment.deadline,
      published: newAssignment.published,
    };

    if (file) {
      const formData = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        formData.append(key, String(value));
      });
      formData.append("file", file);
      createAssignmentApi(formData).then(handleAssignmentResult);
    } else {
      createAssignmentApi(payload).then(handleAssignmentResult);
    }
  }

  function handleAssignmentResult(result) {
      if (!result.ok) {
        console.error("Backend assignment creation failed:", result.message);
        return;
      }
      saveBackendId("assignments", newAssignment.id, result.data?.id);
  }

  return {
    ok: true,
    assignment: newAssignment,
    message: "Assignment created successfully.",
  };
}

export function updateAssignment(assignmentId, updates, user) {
  refreshData();

  const assignment = data.assignments.find((item) => item.id === assignmentId);

  if (!assignment) {
    return { ok: false, message: "Assignment not found." };
  }

  const course = findCourse(assignment.courseId);

  if (!course || !canManageCourse(course, user)) {
    return {
      ok: false,
      message: "You do not have permission to update this assignment.",
    };
  }

  const updatedAssignment = {
    ...assignment,
    ...updates,
    id: assignment.id,
    courseId: assignment.courseId,
    courseCode: assignment.courseCode,
    createdBy: assignment.createdBy,
  };

  if (updates.title !== undefined) {
    updatedAssignment.title = cleanText(updates.title);

    if (!updatedAssignment.title) {
      return { ok: false, message: "Assignment title cannot be empty." };
    }
  }

  if (updates.published !== undefined) {
    updatedAssignment.status = updates.published ? "Published" : "Draft";
  }

  const activeUser = getActiveAccount(user);

  if (activeUser?.role === "Lecturer") {
    const requestedChanges = { ...updatedAssignment };
    delete requestedChanges.id;
    delete requestedChanges.courseId;
    delete requestedChanges.courseCode;
    delete requestedChanges.createdBy;

    return createChangeRequest({
      requester: activeUser,
      targetType: "Assignment",
      targetId: assignmentId,
      action: "Update",
      changes: requestedChanges,
      description: `Update assignment: ${assignment.title}`,
    });
  }

  data = {
    ...data,
    assignments: data.assignments.map((item) =>
      item.id === assignmentId ? updatedAssignment : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not update the assignment." };
  }

  if (assignment.backendId && activeUser?.backendUserId) {
    updateAssignmentApi({
      id: assignment.backendId,
      title: updatedAssignment.title,
      instructions: updatedAssignment.instructions || "",
      deadline: updatedAssignment.deadline,
      published: updatedAssignment.published,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend assignment update failed:", result.message);
      }
    });
  }

  return {
    ok: true,
    assignment: updatedAssignment,
    message: "Assignment updated successfully.",
  };
}

export function publishAssignment(assignmentId, user) {
  return updateAssignment(assignmentId, { published: true }, user);
}

export function deleteAssignment(assignmentId, user) {
  refreshData();

  const assignment = data.assignments.find((item) => item.id === assignmentId);

  if (!assignment) {
    return { ok: false, message: "Assignment not found." };
  }

  const course = findCourse(assignment.courseId);

  if (!course || !canManageCourse(course, user)) {
    return {
      ok: false,
      message: "You do not have permission to delete this assignment.",
    };
  }

  const activeUser = getActiveAccount(user);

  if (activeUser?.role === "Lecturer") {
    return createChangeRequest({
      requester: activeUser,
      targetType: "Assignment",
      targetId: assignmentId,
      action: "Delete",
      changes: {},
      description: `Delete assignment: ${assignment.title}`,
    });
  }

  data = {
    ...data,
    assignments: data.assignments.filter((item) => item.id !== assignmentId),
    submissions: data.submissions.filter(
      (item) => item.assignmentId !== assignmentId,
    ),
    grades: data.grades.filter((item) => item.assignmentId !== assignmentId),
  };

  if (!notify()) {
    return { ok: false, message: "Could not delete the assignment." };
  }

  if (assignment.backendId) {
    deleteAssignmentApi(assignment.backendId).then((result) => {
      if (!result.ok) {
        console.error("Backend assignment deletion failed:", result.message);
      }
    });
  }

  return {
    ok: true,
    message: "Assignment and related submissions and grades have been deleted.",
  };
}

// --------------------------------------------------
// ASSIGNMENT SUBMISSIONS
// --------------------------------------------------

export function addSubmission(submission, student) {
  refreshData();

  if (!student?.id || student.role !== "Student") {
    return {
      ok: false,
      message: "Please sign in with a student account.",
    };
  }

  const registeredStudent = getActiveAccount(student);

  if (!registeredStudent || registeredStudent.role !== "Student") {
    return {
      ok: false,
      message: "Your student account is not active.",
    };
  }

  const assignment = data.assignments.find(
    (item) => item.id === submission?.assignmentId,
  );

  if (!assignment || assignment.published === false) {
    return {
      ok: false,
      message: "This assignment is not available for submission.",
    };
  }

  const enrolled = data.enrollments.some(
    (item) =>
      item.courseId === assignment.courseId && item.studentId === student.id,
  );

  if (!enrolled) {
    return {
      ok: false,
      message: "You must enrol in this course before submitting work.",
    };
  }

  const existingSubmission = data.submissions.find(
    (item) =>
      item.assignmentId === assignment.id && item.studentId === student.id,
  );

  if (existingSubmission) {
    return {
      ok: false,
      message:
        "You have already submitted this assignment. Contact your lecturer if you need to make a correction.",
    };
  }

  const content = cleanText(submission?.content);
  const fileName = cleanText(submission?.fileName);

  if (!content && !fileName) {
    return {
      ok: false,
      message: "Enter your response or attach a file before submitting.",
    };
  }

  const newSubmission = {
    ...submission,
    id: makeId(),
    assignmentId: assignment.id,
    assignmentTitle: assignment.title,
    courseId: assignment.courseId,
    courseCode: assignment.courseCode,
    studentId: student.id,
    studentName: registeredStudent.name,
    content,
    fileName,
    submittedAt: now(),
    status: "Submitted",
  };

  data = {
    ...data,
    submissions: [...data.submissions, newSubmission],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save your submission. Please try again.",
    };
  }

  if (assignment.backendId && registeredStudent.backendUserId) {
    const formData = new FormData();
    formData.append("assignment", assignment.backendId);
    formData.append("content", content);

    if (submission.file instanceof File) {
      formData.append("file", submission.file);
    }

    createSubmissionApi(formData).then((result) => {
      if (!result.ok) {
        console.error("Backend submission failed:", result.message);
        return;
      }
      saveBackendId("submissions", newSubmission.id, result.data?.id);
    });
  }

  return {
    ok: true,
    submission: newSubmission,
    message: "Assignment submitted successfully.",
  };
}

function calculateLetterGrade(score) {
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  return "F";
}

// --------------------------------------------------
// GRADES
// --------------------------------------------------

export function addGrade(grade, lecturer) {
  refreshData();

  const course = grade?.courseId
    ? findCourse(grade.courseId)
    : data.courses.find(
        (item) =>
          cleanText(item.courseCode).toUpperCase() ===
          cleanText(grade?.courseCode).toUpperCase(),
      );

  if (!course || !canManageCourse(course, lecturer)) {
    return {
      ok: false,
      message: "You do not have permission to grade this course.",
    };
  }

  const student = findUser(grade.studentId);

  if (!student || student.role !== "Student" || student.active === false) {
    return {
      ok: false,
      message: "The selected student account is not available.",
    };
  }

  const score = Number(grade.score);

  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return {
      ok: false,
      message: "Enter a valid score between 0 and 100.",
    };
  }

  const existingGrade = data.grades.find(
    (item) =>
      item.studentId === grade.studentId &&
      item.assignmentId === grade.assignmentId &&
      item.courseId === course.id,
  );

  const newGrade = {
    ...(existingGrade || {}),
    ...grade,
    id: existingGrade?.id || makeId(),
    courseId: course.id,
    courseCode: course.courseCode,
    score,
    grade: grade.grade || calculateLetterGrade(score),
    published: existingGrade
      ? existingGrade.published === true
      : grade.published === true,
    createdBy: existingGrade?.createdBy || lecturer.id,
    createdAt: existingGrade?.createdAt || now(),
  };

  data = {
    ...data,
    grades: existingGrade
      ? data.grades.map((item) =>
          item.id === existingGrade.id ? newGrade : item,
        )
      : [...data.grades, newGrade],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the grade.",
    };
  }

  const assignment = data.assignments.find(
    (item) => item.id === newGrade.assignmentId,
  );

  if (
    assignment?.backendId &&
    student.backendUserId &&
    lecturer?.backendUserId
  ) {
    createGradeApi({
      assignment: assignment.backendId,
      student: student.backendUserId,
      score,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend grade creation failed:", result.message);
        return;
      }
      saveBackendId("grades", newGrade.id, result.data?.id);
    });
  }

  return {
    ok: true,
    grade: newGrade,
    message: "Grade saved successfully.",
  };
}

export function publishGrade(gradeId, lecturer) {
  refreshData();

  const grade = data.grades.find((item) => item.id === gradeId);

  if (!grade) {
    return { ok: false, message: "Grade not found." };
  }

  const course = findCourse(grade.courseId);

  if (!course || !canManageCourse(course, lecturer)) {
    return {
      ok: false,
      message: "You do not have permission to publish this grade.",
    };
  }

  data = {
    ...data,
    grades: data.grades.map((item) =>
      item.id === gradeId
        ? { ...item, published: true, publishedAt: now() }
        : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not publish the grade." };
  }

  if (grade.backendId) {
    publishGradeApi(grade.backendId).then((result) => {
      if (!result.ok) {
        console.error("Backend grade publishing failed:", result.message);
      }
    });
  }

  return {
    ok: true,
    message: "Grade published successfully.",
  };
}

// --------------------------------------------------
// ANNOUNCEMENTS
// --------------------------------------------------

export function addAnnouncement(announcement, creator) {
  refreshData();

  if (!isAuthorizedCreator(creator)) {
    return {
      ok: false,
      message:
        "Only an active, approved lecturer or administrator can create announcements.",
    };
  }

  const title = cleanText(announcement?.title);
  const message = cleanText(announcement?.message);

  if (!title || !message) {
    return {
      ok: false,
      message: "Enter an announcement title and message.",
    };
  }

  let course = null;

  if (announcement.courseId) {
    course = findCourse(announcement.courseId);

    if (!course || !canManageCourse(course, creator)) {
      return {
        ok: false,
        message: "You cannot post announcements for this course.",
      };
    }
  } else if (announcement.courseCode) {
    course = data.courses.find(
      (item) =>
        cleanText(item.courseCode).toUpperCase() ===
        cleanText(announcement.courseCode).toUpperCase(),
    );

    if (!course || !canManageCourse(course, creator)) {
      return {
        ok: false,
        message: "You cannot post announcements for this course.",
      };
    }
  }

  const newAnnouncement = {
    ...announcement,
    id: makeId(),
    title,
    message,
    courseId: course?.id || null,
    courseCode: course?.courseCode || null,
    createdBy: creator.id,
    creatorName: creator.name,
    published: announcement.published !== false,
    createdAt: now(),
  };

  data = {
    ...data,
    announcements: [...data.announcements, newAnnouncement],
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not save the announcement.",
    };
  }

  if (creator.backendUserId) {
    createAnnouncementApi({
      course: course?.backendId || null,
      title,
      message,
      audience: announcement.audience || "All",
      published: announcement.published !== false,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend announcement creation failed:", result.message);
        return;
      }
      if (result.data?.id) {
        saveBackendId("announcements", newAnnouncement.id, result.data.id);
      }
    });
  }

  return {
    ok: true,
    announcement: newAnnouncement,
    message: "Announcement posted successfully.",
  };
}

export function updateAnnouncement(announcementId, updates, user) {
  refreshData();

  const announcement = data.announcements.find(
    (item) => item.id === announcementId
  );

  if (!announcement) {
    return { ok: false, message: "Announcement not found." };
  }

  const isAdmin = isAuthorizedAdministrator(user);
  const course = announcement.courseId
    ? findCourse(announcement.courseId)
    : null;

  const isCourseManager = course && canManageCourse(course, user);
  const isCreator =
    announcement.createdBy === user?.id && isAuthorizedCreator(user);

  if (!isAdmin && !isCourseManager && !isCreator) {
    return {
      ok: false,
      message: "You do not have permission to edit this announcement.",
    };
  }

  const changes = {};

  if (updates?.title !== undefined) {
    changes.title = cleanText(updates.title);
    if (!changes.title) {
      return { ok: false, message: "Announcement title is required." };
    }
  }

  if (updates?.message !== undefined) {
    changes.message = cleanText(updates.message);
    if (!changes.message) {
      return { ok: false, message: "Announcement message is required." };
    }
  }

  if (Object.keys(changes).length === 0) {
    return { ok: false, message: "No announcement changes were provided." };
  }

  if (!isAdmin && user?.role === "Lecturer") {
    return createChangeRequest({
      requester: user,
      targetType: "Announcement",
      targetId: announcementId,
      action: "Update",
      changes,
      description: `Edit announcement: ${announcement.title}`,
    });
  }

  data.announcements = data.announcements.map((item) =>
    item.id === announcementId ? { ...item, ...changes } : item
  );

  if (!notify()) {
    return { ok: false, message: "Could not update the announcement." };
  }

  if (announcement.backendId && user?.backendUserId) {
    const updated = data.announcements.find((item) => item.id === announcementId);
    updateAnnouncementApi({
      id: announcement.backendId,
      title: updated.title,
      message: updated.message,
      audience: updated.audience || "All",
      published: updated.published !== false,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend announcement update failed:", result.message);
      }
    });
  }

  return { ok: true, message: "Announcement updated successfully." };
}

export function deleteAnnouncement(announcementId, user) {
  refreshData();

  const announcement = data.announcements.find(
    (item) => item.id === announcementId,
  );

  if (!announcement) {
    return {
      ok: false,
      message: "Announcement not found.",
    };
  }

  const isAdmin = isAuthorizedAdministrator(user);
  const course = announcement.courseId
    ? findCourse(announcement.courseId)
    : null;

  const isCourseManager = course && canManageCourse(course, user);

  const isCreator =
    announcement.createdBy === user?.id && isAuthorizedCreator(user);

  if (!isAdmin && !isCourseManager && !isCreator) {
    return {
      ok: false,
      message: "You do not have permission to delete this announcement.",
    };
  }

  if (!isAdmin && user?.role === "Lecturer") {
    return createChangeRequest({
      requester: user,
      targetType: "Announcement",
      targetId: announcementId,
      action: "Delete",
      description: `Delete announcement: ${announcement.title}`,
    });
  }

  data = {
    ...data,
    announcements: data.announcements.filter(
      (item) => item.id !== announcementId,
    ),
  };

  if (!notify()) {
    return {
      ok: false,
      message: "Could not delete the announcement.",
    };
  }

  if (announcement.backendId && user?.backendUserId) {
    deleteAnnouncementApi(announcement.backendId).then((result) => {
      if (!result.ok) {
        console.error("Backend announcement deletion failed:", result.message);
      }
    });
  }

  return {
    ok: true,
    message: "Announcement deleted successfully.",
  };
}

// --------------------------------------------------
// ADMINISTRATOR COURSE ALLOCATION
// --------------------------------------------------

export function assignCourseLecturer(courseId, lecturerId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message: "Only an active, approved administrator can assign lecturers.",
    };
  }

  const course = findCourse(courseId);
  if (!course) {
    return { ok: false, message: "Course not found." };
  }

  const lecturer = findUser(lecturerId);

  if (
    !lecturer ||
    lecturer.role !== "Lecturer" ||
    lecturer.active === false ||
    lecturer.approved !== true
  ) {
    return {
      ok: false,
      message: "Select an active, approved lecturer.",
    };
  }

  const updatedCourse = {
    ...course,
    lecturerId: lecturer.id,
    lecturerName: lecturer.name,
  };

  data = {
    ...data,
    courses: data.courses.map((item) =>
      item.id === courseId ? updatedCourse : item,
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not assign the lecturer." };
  }

  if (course.backendId && lecturer.backendUserId) {
    updateCourseApi({
      id: course.backendId,
      lecturer: lecturer.backendUserId,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend lecturer assignment failed:", result.message);
      }
    });
  }

  return {
    ok: true,
    course: updatedCourse,
    message: "Lecturer assigned successfully.",
  };
}

export function adminEnrollStudent(courseId, studentId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message: "Only an active, approved administrator can enrol students.",
    };
  }

  const course = findCourse(courseId);
  if (!course) {
    return { ok: false, message: "Course not found." };
  }

  const student = findUser(studentId);

  if (!student || student.role !== "Student" || student.active === false) {
    return {
      ok: false,
      message: "Select an active student account.",
    };
  }

  const alreadyEnrolled = data.enrollments.some(
    (item) => item.courseId === courseId && item.studentId === studentId,
  );

  if (alreadyEnrolled) {
    return {
      ok: false,
      message: "This student is already enrolled in the course.",
    };
  }

  const enrolledCount = data.enrollments.filter(
    (item) => item.courseId === courseId,
  ).length;

  if (enrolledCount >= 40) {
    return {
      ok: false,
      message: "This course has reached its limit of 40 students.",
    };
  }

  const enrollment = {
    id: makeId(),
    courseId,
    studentId,
    enrolledAt: now(),
    enrolledBy: administrator.id,
  };

  data = {
    ...data,
    enrollments: [...data.enrollments, enrollment],
  };

  if (!notify()) {
    return { ok: false, message: "Could not enrol the student." };
  }

  if (course.backendId && student.backendUserId) {
    createEnrollmentApi({
      course: course.backendId,
      student: student.backendUserId,
    }).then((result) => {
      if (!result.ok) {
        console.error("Backend administrator enrolment failed:", result.message);
        return;
      }
      saveBackendId("enrollments", enrollment.id, result.data?.id);
    });
  }

  return {
    ok: true,
    enrollment,
    message: "Student enrolled successfully.",
  };
}

export function adminRemoveStudent(courseId, studentId, administrator) {
  refreshData();

  if (!isAuthorizedAdministrator(administrator)) {
    return {
      ok: false,
      message: "Only an active, approved administrator can remove students.",
    };
  }

  const course = findCourse(courseId);
  if (!course) {
    return { ok: false, message: "Course not found." };
  }

  const enrollmentExists = data.enrollments.some(
    (item) => item.courseId === courseId && item.studentId === studentId,
  );

  if (!enrollmentExists) {
    return {
      ok: false,
      message: "This student is not enrolled in the course.",
    };
  }

  data = {
    ...data,
    enrollments: data.enrollments.filter(
      (item) => !(item.courseId === courseId && item.studentId === studentId),
    ),
  };

  if (!notify()) {
    return { ok: false, message: "Could not remove the student." };
  }

  const enrolledCourse = findCourse(courseId);
  const enrolledStudent = findUser(studentId);

  if (enrolledCourse?.backendId && enrolledStudent?.backendUserId) {
    removeEnrollmentApi(
      enrolledCourse.backendId,
      enrolledStudent.backendUserId,
    ).then((result) => {
      if (!result.ok) console.error("Backend enrolment removal failed:", result.message);
    });
  }

  return {
    ok: true,
    message: "Student removed from the course.",
  };
}


// --------------------------------------------------
// BACKEND ACADEMIC DATA SYNCHRONIZATION
// --------------------------------------------------

export async function syncBackendAcademicData() {
  const results = await Promise.all([
    getCourses(),
    getEnrollments(),
    getAssignments(),
    getSubmissions(),
    getGrades(),
    getAnnouncements(),
    getChangeRequestsApi(),
  ]);

  refreshData();

  const userByBackendId = (id) =>
    data.users.find((item) => item.backendUserId === id) || null;

  const courseByBackendId = (id) =>
    data.courses.find((item) => item.backendId === id) || null;

  const assignmentByBackendId = (id) =>
    data.assignments.find((item) => item.backendId === id) || null;

  function mergeRecords(collection, result, mapRecord) {
    if (!result?.ok || !Array.isArray(result.data)) return;

    const existing = data[collection] || [];
    const incoming = result.data.map((row) => {
      const current = existing.find((item) => item.backendId === row.id);
      const mapped = mapRecord(row, current || {});
      return {
        ...(current || {}),
        ...mapped,
        id: current?.id || makeId(),
        backendId: row.id,
      };
    });

    const incomingIds = new Set(incoming.map((item) => item.backendId));
    data[collection] = [
      ...existing.filter((item) => !item.backendId || !incomingIds.has(item.backendId)),
      ...incoming,
    ];
  }

  // Courses are merged first so other records can resolve course IDs.
  mergeRecords("courses", results[0], (row, current) => {
    const lecturer = userByBackendId(row.lecturer);
    const creator = userByBackendId(row.created_by);
    return {
      ...current,
      courseName: row.course_name,
      courseCode: row.course_code,
      description: row.description || "",
      lecturerId: lecturer?.id || current.lecturerId || null,
      lecturerName: lecturer?.name || current.lecturerName || "",
      createdBy: creator?.id || current.createdBy || null,
      published: row.published,
      createdAt: row.created_at,
    };
  });

  mergeRecords("enrollments", results[1], (row, current) => {
    const course = courseByBackendId(row.course);
    const student = userByBackendId(row.student);
    return {
      ...current,
      courseId: course?.id || current.courseId || null,
      studentId: student?.id || current.studentId || null,
      enrolledAt: row.enrolled_at,
    };
  });

  mergeRecords("assignments", results[2], (row, current) => {
    const course = courseByBackendId(row.course);
    const lecturer = userByBackendId(row.lecturer);
    return {
      ...current,
      courseId: course?.id || current.courseId || null,
      courseCode: course?.courseCode || current.courseCode || "",
      title: row.title,
      instructions: row.instructions || "",
      deadline: row.deadline,
      file: row.file || current.file || null,
      lecturerId: lecturer?.id || current.lecturerId || null,
      published: row.published,
      createdAt: row.created_at,
    };
  });

  mergeRecords("submissions", results[3], (row, current) => {
    const assignment = assignmentByBackendId(row.assignment);
    const student = userByBackendId(row.student);
    return {
      ...current,
      assignmentId: assignment?.id || current.assignmentId || null,
      courseId: assignment?.courseId || current.courseId || null,
      courseCode: assignment?.courseCode || current.courseCode || "",
      studentId: student?.id || current.studentId || null,
      content: row.content || "",
      file: row.file || current.file || null,
      submittedAt: row.submitted_at,
      status: row.status,
    };
  });

  mergeRecords("grades", results[4], (row, current) => {
    const course = courseByBackendId(row.course);
    const assignment = assignmentByBackendId(row.assignment);
    const student = userByBackendId(row.student);
    const creator = userByBackendId(row.created_by);
    return {
      ...current,
      courseId: course?.id || current.courseId || null,
      courseCode: course?.courseCode || current.courseCode || "",
      assignmentId: assignment?.id || current.assignmentId || null,
      studentId: student?.id || current.studentId || null,
      score: row.score,
      grade: row.grade,
      published: row.published,
      createdBy: creator?.id || current.createdBy || null,
      createdAt: row.created_at,
      publishedAt: row.published_at,
    };
  });

  mergeRecords("announcements", results[5], (row, current) => {
    const course = courseByBackendId(row.course);
    const creator = userByBackendId(row.creator);
    return {
      ...current,
      courseId: course?.id || null,
      courseCode: course?.courseCode || null,
      title: row.title,
      message: row.message,
      audience: row.audience,
      createdBy: creator?.id || current.createdBy || null,
      creatorName: creator?.name || current.creatorName || "",
      published: row.published,
      createdAt: row.created_at,
    };
  });

  mergeRecords("changeRequests", results[6], (row, current) => {
    const requester = userByBackendId(row.requester);
    const reviewer = userByBackendId(row.reviewer);
    return {
      ...current,
      requesterId: requester?.id || current.requesterId || null,
      requesterName: requester?.name || current.requesterName || "",
      requesterRole: requester?.role || current.requesterRole || "",
      targetType: row.target_type,
      targetId: row.target_id,
      action: row.action,
      changes: row.changes || {},
      description: row.description || "",
      status: row.status,
      reviewedBy: reviewer?.id || null,
      requestedAt: row.requested_at,
      reviewedAt: row.reviewed_at,
      reviewNote: row.review_note || "",
    };
  });

  // Keep local-only records. Role-filtered API responses are not complete
  // representations of every record in the application.
  notify();
}
