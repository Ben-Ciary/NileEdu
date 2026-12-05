from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Profile


def is_active_administrator(user):
    if not user or not user.is_authenticated:
        return False

    try:
        profile = user.profile
    except Profile.DoesNotExist:
        return False

    return (
        profile.role == Profile.Role.ADMINISTRATOR
        and profile.active
        and profile.approved
        and profile.status == Profile.AccountStatus.APPROVED
    )


def account_data(profile):
    user = profile.user

    return {
        "id": str(user.id),
        "profile_id": str(profile.id),
        "name": user.get_full_name(),
        "email": user.email,
        "role": profile.role,
        "student_id": profile.student_id,
        "staff_id": profile.staff_id,
        "approved": profile.approved,
        "active": profile.active,
        "status": profile.status,
    }


class AdminAccountsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_active_administrator(request.user):
            return Response(
                {"detail": "Administrator permission is required."},
                status=status.HTTP_403_FORBIDDEN,
            )

        profiles = Profile.objects.select_related("user").order_by(
            "created_at"
        )

        return Response(
            {"accounts": [account_data(profile) for profile in profiles]},
            status=status.HTTP_200_OK,
        )


class AdminAccountActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, profile_id, action):
        if not is_active_administrator(request.user):
            return Response(
                {"detail": "Administrator permission is required."},
                status=status.HTTP_403_FORBIDDEN,
            )

        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            id=profile_id,
        )

        if profile.user_id == request.user.id:
            return Response(
                {"detail": "You cannot change your own administrator account."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == "approve":
            profile.approved = True
            profile.active = True
            profile.status = Profile.AccountStatus.APPROVED
            message = "Account approved successfully."

        elif action == "reject":
            profile.approved = False
            profile.active = False
            profile.status = Profile.AccountStatus.REJECTED
            message = "Account rejected successfully."

        elif action == "toggle-active":
            if (
                not profile.approved
                or profile.status != Profile.AccountStatus.APPROVED
            ):
                return Response(
                    {"detail": "Only approved accounts can be activated or deactivated."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            profile.active = not profile.active
            message = (
                "Account activated successfully."
                if profile.active
                else "Account deactivated successfully."
            )

        else:
            return Response(
                {"detail": "Unknown account action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile.save(
            update_fields=["approved", "active", "status"]
        )

        return Response(
            {
                "message": message,
                "account": account_data(profile),
            },
            status=status.HTTP_200_OK,
        )
