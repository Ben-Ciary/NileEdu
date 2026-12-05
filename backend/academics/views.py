from django.contrib.auth import login, logout
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from django.middleware.csrf import get_token
from django.views.decorators.http import require_GET

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.authentication import SessionAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import LoginSerializer, RegistrationSerializer


class RegisterView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)

        if serializer.is_valid():
            profile = serializer.save()
            user = profile.user

            return Response(
                {
                    "message": "Your account has been created successfully. It is awaiting administrator approval.",
                    "user": {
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
                    },
                },
                status=status.HTTP_201_CREATED,
            )

        return Response(
            serializer.errors,
            status=status.HTTP_400_BAD_REQUEST,
        )



@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = LoginSerializer(
            data=request.data,
            context={"request": request},
        )

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = serializer.validated_data["user"]
        profile = serializer.validated_data["profile"]

        login(request, user)

        return Response(
            {
                "message": "Login successful.",
                "user": {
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
                },
            },
            status=status.HTTP_200_OK,
        )


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication]

    def get(self, request):
        user = request.user
        profile = user.profile

        return Response({
            "user": {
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
            },
        }, status=status.HTTP_200_OK)


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [SessionAuthentication]

    def post(self, request):
        logout(request)
        return Response(
            {"message": "Logout successful."},
            status=status.HTTP_200_OK,
        )


@require_GET
def csrf_token_view(request):
    return JsonResponse({"csrfToken": get_token(request)})
