from django.contrib.auth.models import User
from django.test import TestCase

from .models import Profile


class ProfileIdResponseTests(TestCase):
    def setUp(self):
        self.email = "profile-test@example.com"
        self.password = "TestPassword123!"

    def test_registration_returns_user_and_profile_ids(self):
        response = self.client.post(
            "/api/register/",
            {
                "name": "Profile Test",
                "email": self.email,
                "password": self.password,
                "role": "Student",
                "student_id": "PROFILE-TEST-001",
            },
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)

        returned_user = response.json()["user"]
        profile = Profile.objects.get(student_id="PROFILE-TEST-001")

        self.assertEqual(returned_user["id"], str(profile.user.id))
        self.assertEqual(returned_user["profile_id"], str(profile.id))
        self.assertNotEqual(returned_user["id"], returned_user["profile_id"])

    def test_login_returns_user_and_profile_ids(self):
        user = User.objects.create_user(
            username=self.email,
            email=self.email,
            password=self.password,
            first_name="Profile",
            last_name="Test",
        )

        profile = Profile.objects.create(
            user=user,
            role="Student",
            student_id="PROFILE-TEST-002",
            approved=True,
            active=True,
            status="Approved",
        )

        self.client.get("/api/csrf/")

        response = self.client.post(
            "/api/login/",
            {
                "email": self.email,
                "password": self.password,
                "role": "Student",
            },
            content_type="application/json",
            HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value,
        )

        self.assertEqual(response.status_code, 200)

        returned_user = response.json()["user"]

        self.assertEqual(returned_user["id"], str(user.id))
        self.assertEqual(returned_user["profile_id"], str(profile.id))

    def test_current_user_returns_user_and_profile_ids(self):
        user = User.objects.create_user(
            username=self.email,
            email=self.email,
            password=self.password,
        )

        profile = Profile.objects.create(
            user=user,
            role="Student",
            student_id="PROFILE-TEST-003",
            approved=True,
            active=True,
            status="Approved",
        )

        self.client.force_login(user)

        response = self.client.get("/api/me/")

        self.assertEqual(response.status_code, 200)

        returned_user = response.json()["user"]

        self.assertEqual(returned_user["id"], str(user.id))
        self.assertEqual(returned_user["profile_id"], str(profile.id))
