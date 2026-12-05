from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import get_default_password_validators
from django.contrib.auth.password_validation import MinimumLengthValidator
from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework import serializers

from .models import Profile


class RegistrationSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=150)
    email = serializers.EmailField(max_length=150)
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(
        choices=[
            Profile.Role.STUDENT,
            Profile.Role.LECTURER,
        ]
    )
    student_id = serializers.CharField(
        max_length=50, required=False, allow_blank=True
    )
    staff_id = serializers.CharField(
        max_length=50, required=False, allow_blank=True
    )

    def validate(self, attrs):
        name = attrs["name"].strip()
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        role = attrs["role"]

        if not name:
            raise serializers.ValidationError(
                {"name": "Please provide your full name."}
            )

        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                {"email": "An account with this email already exists."}
            )

        if User.objects.filter(username__iexact=email).exists():
            raise serializers.ValidationError(
                {"email": "An account with this email already exists."}
            )

        if role == Profile.Role.STUDENT:
            student_id = attrs.get("student_id", "").strip()

            if not student_id:
                raise serializers.ValidationError(
                    {"student_id": "Student ID is required."}
                )

            if Profile.objects.filter(student_id__iexact=student_id).exists():
                raise serializers.ValidationError(
                    {"student_id": "This student ID is already registered."}
                )

            minimum_length = 6

        else:
            staff_id = attrs.get("staff_id", "").strip()

            if not staff_id:
                raise serializers.ValidationError(
                    {"staff_id": "Staff ID is required."}
                )

            if Profile.objects.filter(staff_id__iexact=staff_id).exists():
                raise serializers.ValidationError(
                    {"staff_id": "This staff ID is already registered."}
                )

            minimum_length = 8

        if len(password) < minimum_length:
            raise serializers.ValidationError(
                {
                    "password": (
                        f"Use a password with at least "
                        f"{minimum_length} characters."
                    )
                }
            )

        name_parts = name.split(maxsplit=1)
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ""

        candidate_user = User(
            username=email,
            email=email,
            first_name=first_name,
            last_name=last_name,
        )

        try:
            for validator in get_default_password_validators():
                if isinstance(validator, MinimumLengthValidator):
                    continue
                validator.validate(password, candidate_user)
        except ValidationError as error:
            raise serializers.ValidationError(
                {"password": error.messages}
            )

        attrs["name"] = name
        attrs["email"] = email

        if role == Profile.Role.STUDENT:
            attrs["student_id"] = student_id
        else:
            attrs["staff_id"] = staff_id

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        name = validated_data.pop("name")
        email = validated_data.pop("email")
        password = validated_data.pop("password")
        role = validated_data.pop("role")

        name_parts = name.split(maxsplit=1)

        user = User.objects.create_user(
            username=email,
            email=email,
            password=password,
            first_name=name_parts[0],
            last_name=name_parts[1] if len(name_parts) > 1 else "",
        )

        profile = Profile.objects.create(
            user=user,
            role=role,
            student_id=validated_data.get("student_id") or None,
            staff_id=validated_data.get("staff_id") or None,
            active=True,
            approved=False,
            status=Profile.AccountStatus.PENDING,
        )

        return profile



class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(choices=Profile.Role.choices)

    def validate(self, attrs):
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        role = attrs["role"]

        user = authenticate(
            request=self.context.get("request"),
            username=email,
            password=password,
        )

        if user is None:
            raise serializers.ValidationError(
                "Email or password is incorrect. Check your details and selected account role."
            )

        try:
            profile = user.profile
        except Profile.DoesNotExist:
            raise serializers.ValidationError(
                "Email or password is incorrect. Check your details and selected account role."
            )

        if profile.role != role:
            raise serializers.ValidationError(
                "Email or password is incorrect. Check your details and selected account role."
            )

        if profile.status == Profile.AccountStatus.REJECTED:
            raise serializers.ValidationError(
                "Your account registration was rejected. Contact the administrator."
            )

        if not profile.active:
            raise serializers.ValidationError(
                "Your account has been deactivated. Contact the administrator."
            )

        if (
            not profile.approved
            or profile.status != Profile.AccountStatus.APPROVED
        ):
            raise serializers.ValidationError(
                "Your account is awaiting administrator approval."
            )

        attrs["user"] = user
        attrs["profile"] = profile
        return attrs
