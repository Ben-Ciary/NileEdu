const API_BASE = "/api";

async function getCsrfToken() {
  const response = await fetch(`${API_BASE}/csrf/`, {
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Could not obtain a secure server token.");
  }

  const data = await response.json();
  return data.csrfToken;
}

async function request(endpoint, method = "GET", payload = null, isFile = false) {
  try {
    const headers = {
      Accept: "application/json",
    };

    const options = {
      method,
      credentials: "include",
      headers,
    };

    if (method !== "GET") {
      headers["X-CSRFToken"] = await getCsrfToken();

      if (isFile) {
        options.body = payload;
      } else {
        headers["Content-Type"] = "application/json";
        options.body = JSON.stringify(payload || {});
      }
    }

    const response = await fetch(`${API_BASE}/${endpoint}/`, options);
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const message =
        data.detail ||
        Object.values(data).flat().join(" ") ||
        "The academic request failed.";

      return { ok: false, data: null, message };
    }

    return { ok: true, data, message: "" };
  } catch {
    return {
      ok: false,
      data: null,
      message: "Unable to connect to the academic server.",
    };
  }
}

export const getCourses = () => request("courses");
export const createCourse = (payload) => request("courses", "POST", payload);

export const getEnrollments = () => request("enrollments");
export const createEnrollment = (payload) =>
  request("enrollments", "POST", payload);

export const getAssignments = () => request("assignments");
export const createAssignment = (payload) =>
  request("assignments", "POST", payload, payload instanceof FormData);

export const getSubmissions = () => request("submissions");
export const createSubmission = (payload) =>
  request("submissions", "POST", payload, true);

export const getGrades = () => request("grades");
export const createGrade = (payload) => request("grades", "POST", payload);
export const publishGrade = (gradeId) =>
  request(`grades/${gradeId}/publish`, "POST", {});

export const getAnnouncements = () => request("announcements");
export const createAnnouncement = (payload) =>
  request("announcements", "POST", payload);

export const updateCourse = (payload) =>
  request("courses", "PUT", payload);

export const deleteCourse = (courseId) =>
  request("courses", "DELETE", { id: courseId });

export const removeEnrollment = (courseId, studentId) =>
  request("enrollments/remove", "POST", {
    course: courseId,
    student: studentId,
  });

export const updateAssignment = (payload) =>
  request("assignments", "PUT", payload);

export const deleteAssignment = (assignmentId) =>
  request("assignments", "DELETE", { id: assignmentId });

export const updateAnnouncement = (payload) =>
  request("announcements", "PUT", payload);

export const deleteAnnouncement = (announcementId) =>
  request("announcements", "DELETE", { id: announcementId });

export const getChangeRequests = () => request("change-requests");
export const reviewChangeRequest = (payload) =>
  request("change-requests", "POST", payload);

// Submit a lecturer or student change request for administrator review.
export const submitChangeRequest = (payload) =>
  request("change-requests", "POST", {
    ...payload,
    submit_request: true,
  });
