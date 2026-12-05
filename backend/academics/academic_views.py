from django.db import transaction, models
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Course, Enrollment, Profile, ChangeRequest,
    Assignment, Submission, Grade, Announcement,
)
from .academic_serializers import (
    CourseSerializer, EnrollmentSerializer, ChangeRequestSerializer,
    AssignmentSerializer, SubmissionSerializer, GradeSerializer,
    AnnouncementSerializer,
)


def get_active_profile(user):
    try:
        profile = user.profile
    except Profile.DoesNotExist:
        return None

    if (
        not profile.active
        or not profile.approved
        or profile.status != Profile.AccountStatus.APPROVED
    ):
        return None

    return profile


class CoursesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)

        if not profile:
            return Response(
                {"detail": "An approved active account is required."},
                status=status.HTTP_403_FORBIDDEN,
            )

        courses = Course.objects.all().order_by("course_name")

        if profile.role == Profile.Role.STUDENT:
            courses = courses.filter(published=True)

        elif profile.role == Profile.Role.LECTURER:
            courses = courses.filter(lecturer=request.user)

        return Response(CourseSerializer(courses, many=True).data)

    def post(self, request):
        profile = get_active_profile(request.user)

        if not profile or profile.role not in [
            Profile.Role.LECTURER,
            Profile.Role.ADMINISTRATOR,
        ]:
            return Response(
                {"detail": "You cannot create courses."},
                status=status.HTTP_403_FORBIDDEN,
            )

        course_name = request.data.get("course_name", "").strip()
        course_code = request.data.get("course_code", "").strip()
        description = request.data.get("description", "").strip()

        if not course_name or not course_code:
            return Response(
                {"detail": "Course name and course code are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if Course.objects.filter(course_code__iexact=course_code).exists():
            return Response(
                {"detail": "This course code already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if profile.role == Profile.Role.LECTURER:
            change_request = ChangeRequest.objects.create(
                requester=request.user,
                target_type="Course",
                action="Create",
                changes={
                    "course_name": course_name,
                    "course_code": course_code,
                    "description": description,
                    "lecturer_id": str(request.user.id),
                },
                description=f"Request to create course {course_name}.",
            )

            return Response(
                {
                    "message": "Course creation request submitted for administrator approval.",
                    "request_id": str(change_request.id),
                },
                status=status.HTTP_202_ACCEPTED,
            )

        course = Course.objects.create(
            course_name=course_name,
            course_code=course_code,
            description=description,
            created_by=request.user,
        )

        return Response(
            CourseSerializer(course).data,
            status=status.HTTP_201_CREATED,
        )


    def put(self, request, *args, **kwargs):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can update courses."},
                status=status.HTTP_403_FORBIDDEN,
            )

        course_id = request.data.get("id")
        course = Course.objects.filter(id=course_id).first()
        if not course:
            return Response(
                {"detail": "Course not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        allowed = {
            key: request.data[key]
            for key in ("course_name", "course_code", "description", "published", "lecturer")
            if key in request.data
        }

        serializer = CourseSerializer(course, data=allowed, partial=True)
        if serializer.is_valid():
            lecturer = serializer.validated_data.get("lecturer")
            if lecturer:
                lecturer_profile = get_active_profile(lecturer)
                if not lecturer_profile or lecturer_profile.role != Profile.Role.LECTURER:
                    return Response(
                        {"detail": "Select an active, approved lecturer."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            serializer.save()
            return Response(serializer.data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, *args, **kwargs):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can delete courses."},
                status=status.HTTP_403_FORBIDDEN,
            )

        course_id = request.data.get("id") or request.query_params.get("id")
        course = Course.objects.filter(id=course_id).first()
        if not course:
            return Response(
                {"detail": "Course not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        course.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)




class EnrollmentsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)

        if not profile:
            return Response(
                {"detail": "An approved active account is required."},
                status=status.HTTP_403_FORBIDDEN,
            )

        enrollments = Enrollment.objects.select_related(
            "course", "student"
        )

        if profile.role == Profile.Role.STUDENT:
            enrollments = enrollments.filter(student=request.user)

        elif profile.role == Profile.Role.LECTURER:
            enrollments = enrollments.filter(
                course__lecturer=request.user
            )

        return Response(
            EnrollmentSerializer(enrollments, many=True).data
        )

    @transaction.atomic
    def post(self, request):
        profile = get_active_profile(request.user)

        if not profile:
            return Response(
                {"detail": "An approved active account is required."},
                status=status.HTTP_403_FORBIDDEN,
            )

        course_id = request.data.get("course")

        try:
            course = Course.objects.select_for_update().get(id=course_id)
        except (Course.DoesNotExist, ValueError, TypeError):
            return Response(
                {"detail": "Course not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if profile.role == Profile.Role.STUDENT:
            student = request.user

            if not course.published:
                return Response(
                    {"detail": "This course is not available for enrolment."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        elif profile.role == Profile.Role.ADMINISTRATOR:
            student_id = request.data.get("student")

            from django.contrib.auth import get_user_model
            User = get_user_model()

            try:
                student = User.objects.get(
                    id=student_id,
                    profile__role=Profile.Role.STUDENT,
                    profile__active=True,
                    profile__approved=True,
                    profile__status=Profile.AccountStatus.APPROVED,
                )
            except (User.DoesNotExist, ValueError, TypeError):
                return Response(
                    {"detail": "An active approved student is required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        else:
            return Response(
                {"detail": "You cannot enrol students."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if Enrollment.objects.filter(
            course=course,
            student=student,
        ).exists():
            return Response(
                {"detail": "This student is already enrolled."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if Enrollment.objects.filter(course=course).count() >= 40:
            return Response(
                {"detail": "This course has reached its 40-student limit."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        enrollment = Enrollment.objects.create(
            course=course,
            student=student,
            enrolled_by=request.user,
        )

        return Response(
            EnrollmentSerializer(enrollment).data,
            status=status.HTTP_201_CREATED,
        )



class EnrollmentRemoveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can remove student enrolments."},
                status=status.HTTP_403_FORBIDDEN,
            )

        course_id = request.data.get("course")
        student_id = request.data.get("student")

        enrollment = Enrollment.objects.filter(
            course_id=course_id,
            student_id=student_id,
        ).first()

        if not enrollment:
            return Response(
                {"detail": "Student enrolment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        enrollment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)




class ChangeRequestsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from .models import ChangeRequest, Profile
        from .academic_serializers import ChangeRequestSerializer

        profile = get_active_profile(request.user)
        if not profile:
            return Response(
                {"detail": "Your account is not active."},
                status=status.HTTP_403_FORBIDDEN,
            )

        requests = ChangeRequest.objects.select_related(
            "requester", "reviewer"
        ).order_by("-requested_at")

        if profile.role in (Profile.Role.LECTURER, Profile.Role.STUDENT):
            requests = requests.filter(requester=request.user)
        elif profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "You are not allowed to view change requests."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(
            ChangeRequestSerializer(requests, many=True).data
        )

    def post(self, request):
        from django.contrib.auth import get_user_model
        from django.db import transaction
        from .models import (
            Profile, ChangeRequest, Course, Assignment,
            Announcement,
        )
        from .academic_serializers import ChangeRequestSerializer

        profile = get_active_profile(request.user)

        # Allow active students and lecturers to submit requests.
        if request.data.get("submit_request") is True:
            if not profile or profile.role not in (
                Profile.Role.STUDENT,
                Profile.Role.LECTURER,
            ):
                return Response(
                    {"detail": "Only active students and lecturers can submit requests."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            target_type = request.data.get(
                "target_type", request.data.get("targetType", "")
            )
            target_id = request.data.get(
                "target_id", request.data.get("targetId")
            )
            operation = request.data.get("operation", request.data.get("action", ""))
            changes = request.data.get("changes", {})
            description = request.data.get("description", "")

            if target_type not in (
                "User", "Course", "Assignment", "Announcement"
            ) or operation not in ("Create", "Update", "Delete"):
                return Response(
                    {"detail": "Invalid change request type or action."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not isinstance(changes, dict):
                return Response(
                    {"detail": "Request changes must be an object."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            change_request_data = {
                "requester": request.user,
                "target_type": target_type,
                "target_id": target_id,
                "action": operation,
                "changes": changes,
                "description": description,
            }
            if request.data.get("id"):
                change_request_data["id"] = request.data["id"]

            change_request = ChangeRequest.objects.create(**change_request_data)
            return Response(
                ChangeRequestSerializer(change_request).data,
                status=status.HTTP_201_CREATED,
            )

        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can review requests."},
                status=status.HTTP_403_FORBIDDEN,
            )

        request_id = request.data.get("request_id")
        action = request.data.get("action")
        review_note = request.data.get("review_note", "")

        if action not in ("approve", "reject"):
            return Response(
                {"detail": "Choose approve or reject."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                change_request = ChangeRequest.objects.select_for_update().get(
                    id=request_id
                )

                if change_request.status != ChangeRequest.RequestStatus.PENDING:
                    return Response(
                        {"detail": "This request has already been reviewed."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                if action == "approve":
                    changes = change_request.changes or {}
                    target_type = change_request.target_type
                    target_id = change_request.target_id
                    operation = change_request.action

                    def value(*keys, default=None):
                        for key in keys:
                            if key in changes:
                                return changes[key]
                        return default

                    if target_type == "Course":
                        if operation == "Create":
                            course_code = str(
                                value("course_code", "courseCode", default="")
                            ).strip()
                            course_name = str(
                                value("course_name", "courseName", default="")
                            ).strip()

                            if not course_code or not course_name:
                                return Response(
                                    {"detail": "Course name and course code are required."},
                                    status=status.HTTP_400_BAD_REQUEST,
                                )

                            if Course.objects.filter(course_code__iexact=course_code).exists():
                                return Response(
                                    {"detail": "That course code already exists."},
                                    status=status.HTTP_400_BAD_REQUEST,
                                )

                            lecturer = change_request.requester
                            lecturer_id = value("lecturer_id", "lecturerId")
                            if lecturer_id and str(lecturer_id) != str(lecturer.id):
                                return Response(
                                    {"detail": "A lecturer can only request a course for themselves."},
                                    status=status.HTTP_400_BAD_REQUEST,
                                )

                            lecturer_profile = get_active_profile(lecturer)
                            if not lecturer_profile or lecturer_profile.role != Profile.Role.LECTURER:
                                return Response(
                                    {"detail": "The requesting lecturer is not active and approved."},
                                    status=status.HTTP_400_BAD_REQUEST,
                                )

                            Course.objects.create(
                                course_name=course_name,
                                course_code=course_code,
                                description=value("description", default=""),
                                lecturer=lecturer,
                                created_by=lecturer,
                                published=value("published", default=False),
                            )

                        elif operation in ("Update", "Delete"):
                            obj = Course.objects.select_for_update().filter(
                                id=target_id
                            ).first()
                            if not obj:
                                return Response(
                                    {"detail": "The requested course was not found."},
                                    status=status.HTTP_404_NOT_FOUND,
                                )

                            if operation == "Delete":
                                obj.delete()
                            else:
                                fields = {
                                    "course_name": ("course_name", "courseName"),
                                    "course_code": ("course_code", "courseCode"),
                                    "description": ("description",),
                                    "published": ("published",),
                                }
                                for field, keys in fields.items():
                                    new_value = value(*keys)
                                    if new_value is not None:
                                        setattr(obj, field, new_value)

                                if Course.objects.exclude(id=obj.id).filter(
                                    course_code__iexact=obj.course_code
                                ).exists():
                                    return Response(
                                        {"detail": "That course code is already in use."},
                                        status=status.HTTP_400_BAD_REQUEST,
                                    )
                                obj.save()
                        else:
                            return Response(
                                {"detail": "Unsupported course request action."},
                                status=status.HTTP_400_BAD_REQUEST,
                            )

                    elif target_type == "Assignment":
                        obj = Assignment.objects.select_for_update().filter(
                            id=target_id
                        ).first()
                        if not obj:
                            return Response(
                                {"detail": "The requested assignment was not found."},
                                status=status.HTTP_404_NOT_FOUND,
                            )

                        if operation == "Delete":
                            obj.delete()
                        elif operation == "Update":
                            fields = {
                                "title": ("title",),
                                "instructions": ("instructions",),
                                "deadline": ("deadline",),
                                "published": ("published",),
                            }
                            for field, keys in fields.items():
                                new_value = value(*keys)
                                if new_value is not None:
                                    setattr(obj, field, new_value)
                            obj.save()
                        else:
                            return Response(
                                {"detail": "Unsupported assignment request action."},
                                status=status.HTTP_400_BAD_REQUEST,
                            )

                    elif target_type == "Announcement":
                        obj = Announcement.objects.select_for_update().filter(
                            id=target_id
                        ).first()
                        if not obj:
                            return Response(
                                {"detail": "The requested announcement was not found."},
                                status=status.HTTP_404_NOT_FOUND,
                            )

                        if operation == "Delete":
                            obj.delete()
                        elif operation == "Update":
                            for field in ("title", "message", "audience", "published"):
                                new_value = value(field)
                                if new_value is not None:
                                    setattr(obj, field, new_value)
                            obj.save()
                        else:
                            return Response(
                                {"detail": "Unsupported announcement request action."},
                                status=status.HTTP_400_BAD_REQUEST,
                            )

                    elif target_type == "User" and operation == "Update":
                        User = get_user_model()
                        target_profile = Profile.objects.select_for_update().filter(
                            user=change_request.requester
                        ).select_related("user").first()

                        if not target_profile:
                            return Response(
                                {"detail": "The requested account was not found."},
                                status=status.HTTP_404_NOT_FOUND,
                            )

                        user = target_profile.user

                        new_name = value("name")
                        if new_name is not None:
                            name_parts = str(new_name).strip().split(maxsplit=1)
                            user.first_name = name_parts[0] if name_parts else ""
                            user.last_name = name_parts[1] if len(name_parts) > 1 else ""

                        new_email = value("email")
                        if new_email is not None:
                            user.email = new_email
                            user.username = new_email

                        for field, keys in {
                            "first_name": ("first_name", "firstName"),
                            "last_name": ("last_name", "lastName"),
                            "username": ("username",),
                        }.items():
                            new_value = value(*keys)
                            if new_value is not None:
                                setattr(user, field, new_value)

                        user.save()

                        new_preferences = value("preferences")
                        if new_preferences is not None:
                            target_profile.preferences = new_preferences

                        for field in ("active", "approved", "status"):
                            new_value = value(field)
                            if new_value is not None:
                                setattr(target_profile, field, new_value)
                        target_profile.save()

                    else:
                        return Response(
                            {"detail": "This request type is not supported."},
                            status=status.HTTP_400_BAD_REQUEST,
                        )

                    change_request.status = ChangeRequest.RequestStatus.APPROVED
                else:
                    change_request.status = ChangeRequest.RequestStatus.REJECTED

                change_request.reviewer = request.user
                change_request.reviewed_at = timezone.now()
                change_request.review_note = review_note
                change_request.save()

        except ChangeRequest.DoesNotExist:
            return Response(
                {"detail": "Change request not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        return Response(ChangeRequestSerializer(change_request).data)
class AssignmentsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)
        if not profile:
            return Response({"detail": "An approved active account is required."},
                            status=status.HTTP_403_FORBIDDEN)

        items = Assignment.objects.select_related("course", "lecturer")

        if profile.role == Profile.Role.STUDENT:
            enrolled_ids = Enrollment.objects.filter(
                student=request.user
            ).values_list("course_id", flat=True)
            items = items.filter(course_id__in=enrolled_ids, published=True)
        elif profile.role == Profile.Role.LECTURER:
            items = items.filter(course__lecturer=request.user)

        return Response(AssignmentSerializer(items.order_by("deadline"), many=True).data)

    def post(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role not in [
            Profile.Role.LECTURER, Profile.Role.ADMINISTRATOR
        ]:
            return Response({"detail": "You cannot create assignments."},
                            status=status.HTTP_403_FORBIDDEN)

        course = Course.objects.filter(id=request.data.get("course")).first()
        if not course:
            return Response({"detail": "Course not found."},
                            status=status.HTTP_404_NOT_FOUND)

        if profile.role == Profile.Role.LECTURER and course.lecturer_id != request.user.id:
            return Response({"detail": "You can only manage your own courses."},
                            status=status.HTTP_403_FORBIDDEN)

        serializer = AssignmentSerializer(data=request.data)
        if serializer.is_valid():
            assignment = serializer.save(
                lecturer=request.user,
                published=str(request.data.get("published", "true")).lower() in ("true", "1", "yes"),
            )
            return Response(AssignmentSerializer(assignment).data,
                            status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


    def put(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can directly update assignments."},
                status=status.HTTP_403_FORBIDDEN,
            )

        assignment = Assignment.objects.filter(id=request.data.get("id")).first()
        if not assignment:
            return Response(
                {"detail": "Assignment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        allowed = {
            key: request.data[key]
            for key in ("title", "instructions", "deadline", "published")
            if key in request.data
        }
        serializer = AssignmentSerializer(assignment, data=allowed, partial=True)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can directly delete assignments."},
                status=status.HTTP_403_FORBIDDEN,
            )

        assignment = Assignment.objects.filter(
            id=request.data.get("id") or request.query_params.get("id")
        ).first()
        if not assignment:
            return Response(
                {"detail": "Assignment not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        assignment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)




class SubmissionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)
        if not profile:
            return Response({"detail": "An approved active account is required."},
                            status=status.HTTP_403_FORBIDDEN)

        items = Submission.objects.select_related(
            "assignment", "assignment__course", "student"
        )

        if profile.role == Profile.Role.STUDENT:
            items = items.filter(student=request.user)
        elif profile.role == Profile.Role.LECTURER:
            items = items.filter(assignment__course__lecturer=request.user)

        return Response(SubmissionSerializer(items.order_by("-submitted_at"), many=True).data)

    def post(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.STUDENT:
            return Response({"detail": "Only students can submit assignments."},
                            status=status.HTTP_403_FORBIDDEN)

        assignment = Assignment.objects.filter(
            id=request.data.get("assignment"),
            published=True,
        ).select_related("course").first()

        if not assignment:
            return Response({"detail": "Published assignment not found."},
                            status=status.HTTP_404_NOT_FOUND)

        if not Enrollment.objects.filter(
            course=assignment.course, student=request.user
        ).exists():
            return Response({"detail": "You are not enrolled in this course."},
                            status=status.HTTP_403_FORBIDDEN)

        if Submission.objects.filter(
            assignment=assignment, student=request.user
        ).exists():
            return Response({"detail": "You have already submitted this assignment."},
                            status=status.HTTP_400_BAD_REQUEST)

        uploaded_file = request.FILES.get("file")
        content = request.data.get("content", "")
        if not content and not uploaded_file:
            return Response({"detail": "Provide submission text or a file."},
                            status=status.HTTP_400_BAD_REQUEST)

        submission = Submission.objects.create(
            assignment=assignment,
            student=request.user,
            content=content,
            file=uploaded_file,
            status="Late" if assignment.deadline < timezone.localdate() else "Submitted",
        )
        return Response(SubmissionSerializer(submission).data,
                        status=status.HTTP_201_CREATED)


class GradesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)
        if not profile:
            return Response({"detail": "An approved active account is required."},
                            status=status.HTTP_403_FORBIDDEN)

        items = Grade.objects.select_related("course", "assignment", "student")
        if profile.role == Profile.Role.STUDENT:
            items = items.filter(student=request.user, published=True)
        elif profile.role == Profile.Role.LECTURER:
            items = items.filter(course__lecturer=request.user)

        return Response(GradeSerializer(items.order_by("-created_at"), many=True).data)

    def post(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role not in [
            Profile.Role.LECTURER, Profile.Role.ADMINISTRATOR
        ]:
            return Response({"detail": "You cannot create grades."},
                            status=status.HTTP_403_FORBIDDEN)

        assignment = Assignment.objects.filter(
            id=request.data.get("assignment")
        ).select_related("course").first()
        student = get_user_model().objects.filter(
            id=request.data.get("student"),
            profile__role=Profile.Role.STUDENT,
            profile__active=True,
            profile__approved=True,
            profile__status=Profile.AccountStatus.APPROVED,
        ).first()

        if not assignment or not student:
            return Response({"detail": "A valid assignment and approved student are required."},
                            status=status.HTTP_400_BAD_REQUEST)

        course = assignment.course
        if profile.role == Profile.Role.LECTURER and course.lecturer_id != request.user.id:
            return Response({"detail": "You can only grade your own courses."},
                            status=status.HTTP_403_FORBIDDEN)

        if not Enrollment.objects.filter(course=course, student=student).exists():
            return Response({"detail": "The student is not enrolled in this course."},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            score = int(request.data.get("score"))
        except (TypeError, ValueError):
            return Response({"detail": "Score must be a number from 0 to 100."},
                            status=status.HTTP_400_BAD_REQUEST)

        if not 0 <= score <= 100:
            return Response({"detail": "Score must be from 0 to 100."},
                            status=status.HTTP_400_BAD_REQUEST)

        letter = "A" if score >= 80 else "B" if score >= 70 else "C" if score >= 60 else "D" if score >= 50 else "F"

        existing_grade = Grade.objects.filter(
            assignment=assignment,
            student=student,
        ).first()

        grade, created = Grade.objects.update_or_create(
            assignment=assignment,
            student=student,
            defaults={
                "course": course,
                "score": score,
                "grade": letter,
                "published": existing_grade.published if existing_grade else False,
                "created_by": existing_grade.created_by if existing_grade else request.user,
                "published_at": existing_grade.published_at if existing_grade else None,
            },
        )
        return Response(GradeSerializer(grade).data,
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class GradePublishView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, grade_id):
        profile = get_active_profile(request.user)
        if not profile or profile.role not in [
            Profile.Role.LECTURER, Profile.Role.ADMINISTRATOR
        ]:
            return Response({"detail": "You cannot publish grades."},
                            status=status.HTTP_403_FORBIDDEN)

        grade = Grade.objects.filter(id=grade_id).select_related("course").first()
        if not grade:
            return Response({"detail": "Grade not found."},
                            status=status.HTTP_404_NOT_FOUND)

        if profile.role == Profile.Role.LECTURER and grade.course.lecturer_id != request.user.id:
            return Response({"detail": "You can only publish grades for your own courses."},
                            status=status.HTTP_403_FORBIDDEN)

        grade.published = True
        grade.published_at = timezone.now()
        grade.save(update_fields=["published", "published_at"])
        return Response(GradeSerializer(grade).data)


class AnnouncementsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_active_profile(request.user)
        if not profile:
            return Response({"detail": "An approved active account is required."},
                            status=status.HTTP_403_FORBIDDEN)

        items = Announcement.objects.select_related("course", "creator")
        if profile.role == Profile.Role.STUDENT:
            enrolled_ids = Enrollment.objects.filter(
                student=request.user
            ).values_list("course_id", flat=True)
            items = items.filter(published=True).filter(
                models.Q(course__isnull=True) | models.Q(course_id__in=enrolled_ids)
            )
        elif profile.role == Profile.Role.LECTURER:
            items = items.filter(
                models.Q(course__isnull=True) | models.Q(course__lecturer=request.user)
            )

        return Response(AnnouncementSerializer(items.order_by("-created_at"), many=True).data)

    def post(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role not in [
            Profile.Role.LECTURER, Profile.Role.ADMINISTRATOR
        ]:
            return Response({"detail": "You cannot create announcements."},
                            status=status.HTTP_403_FORBIDDEN)

        course = None
        course_id = request.data.get("course")
        if course_id:
            course = Course.objects.filter(id=course_id).first()
            if not course:
                return Response({"detail": "Course not found."},
                                status=status.HTTP_404_NOT_FOUND)
            if profile.role == Profile.Role.LECTURER and course.lecturer_id != request.user.id:
                return Response({"detail": "You can only announce to your own courses."},
                                status=status.HTTP_403_FORBIDDEN)

        serializer = AnnouncementSerializer(data=request.data)
        if serializer.is_valid():
            announcement = serializer.save(creator=request.user, course=course)
            return Response(AnnouncementSerializer(announcement).data,
                            status=status.HTTP_201_CREATED)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def put(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can directly update announcements."},
                status=status.HTTP_403_FORBIDDEN,
            )

        announcement = Announcement.objects.filter(id=request.data.get("id")).first()
        if not announcement:
            return Response(
                {"detail": "Announcement not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        allowed = {
            key: request.data[key]
            for key in ("title", "message", "audience", "published")
            if key in request.data
        }
        serializer = AnnouncementSerializer(
            announcement, data=allowed, partial=True
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)

        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request):
        profile = get_active_profile(request.user)
        if not profile or profile.role != Profile.Role.ADMINISTRATOR:
            return Response(
                {"detail": "Only administrators can directly delete announcements."},
                status=status.HTTP_403_FORBIDDEN,
            )

        announcement = Announcement.objects.filter(
            id=request.data.get("id") or request.query_params.get("id")
        ).first()
        if not announcement:
            return Response(
                {"detail": "Announcement not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        announcement.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


