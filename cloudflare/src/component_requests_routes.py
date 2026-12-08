import json
import logging
import re
from typing import Any, Dict, Optional

try:
    from workers import Response
except ImportError:
    class Response:
        def __init__(self, body: Any = "", status: int = 200, headers: Optional[Dict[str, str]] = None):
            self.body = body
            self.status = status
            self.headers = headers or {}

try:
    from component_requests_dal import ComponentRequestsDAL
except ImportError:
    from src.component_requests_dal import ComponentRequestsDAL

logger = logging.getLogger("cce_component_requests_routes")


def get_cors_headers() -> Dict[str, str]:
    try:
        from main import get_cors_headers as _gch
        return _gch()
    except Exception:
        return {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
        }


def json_response(data: Any, status: int = 200) -> Response:
    headers = get_cors_headers()
    headers["Content-Type"] = "application/json"
    return Response(json.dumps(data, default=str), status=status, headers=headers)


def error_response(detail: str, status: int = 400) -> Response:
    return json_response({"detail": detail}, status=status)


async def handle_component_requests(
    request: Any,
    path: str,
    method: str,
    body: Dict[str, Any],
    query_params: Dict[str, Any],
    current_user: Optional[Dict[str, Any]],
    raw_dal: Any,
    env: Any,
) -> Optional[Response]:
    """
    Handles:
    - /api/v1/component-requests (HOD & Admin Management)
    - /api/v1/student/submission-requests (Student In-App Requests & Status)
    """
    is_staff_route = path.startswith("/api/v1/component-requests")
    is_student_route = path.startswith("/api/v1/student/submission-requests")

    if not (is_staff_route or is_student_route):
        return None

    if not hasattr(env, "DB"):
        return error_response("Database binding DB is not available", 500)

    if not current_user:
        return error_response("Unauthorized: Please log in to access this resource", 401)

    role = str(current_user.get("token_role") or current_user.get("role") or "").lower()
    user_id = str(current_user.get("id") or current_user.get("user_id") or "")
    dal = ComponentRequestsDAL(env.DB)

    # =========================================================================
    # A. Student Submission Requests (/api/v1/student/submission-requests)
    # =========================================================================
    if is_student_route:
        if role != "student":
            return error_response("Forbidden: Student access required", 403)

        if path == "/api/v1/student/submission-requests" and method == "GET":
            res = await dal.list_student_requests(user_id)
            return json_response(res)

        m_read = re.match(r"^/api/v1/student/submission-requests/([a-zA-Z0-9_\-]+)/read$", path)
        if m_read and method == "POST":
            try:
                res = await dal.mark_request_read(m_read.group(1), user_id)
                return json_response(res)
            except ValueError as ve:
                return error_response(str(ve), 404)

        m_single = re.match(r"^/api/v1/student/submission-requests/([a-zA-Z0-9_\-]+)$", path)
        if m_single and method == "GET":
            mark_read = str(query_params.get("mark_read", ["false"])[0]).lower() == "true"
            req_item = await dal.get_student_request_by_id(m_single.group(1), user_id, mark_read=mark_read)
            if not req_item:
                return error_response("Submission request not found", 404)
            return json_response(req_item)

        return error_response(f"Student submission request route '{method} {path}' not found", 404)

    # =========================================================================
    # B. HOD & Admin Request Management (/api/v1/component-requests)
    # =========================================================================
    if is_staff_route:
        if role not in ("hod", "admin"):
            return error_response("Forbidden: HOD or Admin access required", 403)

        if path == "/api/v1/component-requests/audience-summary" and method == "GET":
            summary = await dal.get_audience_summary()
            return json_response(summary)

        if path == "/api/v1/component-requests" and method == "GET":
            st_filter = query_params.get("status", [None])[0]
            comp_filter = query_params.get("component_id", [None])[0]
            sem_filter = query_params.get("semester_id", [None])[0]
            srch_filter = query_params.get("search", [None])[0]
            items = await dal.list_requests(
                status=st_filter,
                component_id=comp_filter,
                semester_id=sem_filter,
                search=srch_filter,
            )
            return json_response({"requests": items, "count": len(items)})

        if path == "/api/v1/component-requests" and method == "POST":
            try:
                created = await dal.create_request(body, user_id)
                return json_response(created, 201)
            except ValueError as ve:
                return error_response(str(ve), 400)
            except Exception as ex:
                logger.error("Failed to create component submission request: %s", ex)
                return error_response(f"Failed to create submission request: {str(ex)}", 500)

        m_pub = re.match(r"^/api/v1/component-requests/([a-zA-Z0-9_\-]+)/publish$", path)
        if m_pub and method == "POST":
            try:
                updated = await dal.publish_request(m_pub.group(1), user_id)
                return json_response({"message": "Submission request published to all active students.", "request": updated})
            except ValueError as ve:
                return error_response(str(ve), 400)

        m_close = re.match(r"^/api/v1/component-requests/([a-zA-Z0-9_\-]+)/close$", path)
        if m_close and method == "POST":
            try:
                updated = await dal.close_request(m_close.group(1), user_id)
                return json_response({"message": "Submission request closed.", "request": updated})
            except ValueError as ve:
                return error_response(str(ve), 400)

        m_arch = re.match(r"^/api/v1/component-requests/([a-zA-Z0-9_\-]+)/archive$", path)
        if m_arch and method == "POST":
            try:
                updated = await dal.archive_request(m_arch.group(1), user_id)
                return json_response({"message": "Submission request archived.", "request": updated})
            except ValueError as ve:
                return error_response(str(ve), 400)

        m_single = re.match(r"^/api/v1/component-requests/([a-zA-Z0-9_\-]+)$", path)
        if m_single:
            req_id = m_single.group(1)
            if method == "GET":
                detail = await dal.get_request_detail(req_id, include_recipients=True)
                if not detail:
                    return error_response("Submission request not found", 404)
                return json_response(detail)
            elif method in ("PUT", "PATCH"):
                try:
                    updated = await dal.update_request(req_id, body, user_id)
                    return json_response(updated)
                except ValueError as ve:
                    return error_response(str(ve), 400)
            elif method == "DELETE":
                try:
                    res = await dal.delete_request(req_id)
                    return json_response(res)
                except LookupError as le:
                    return error_response(str(le), 404)
                except ValueError as ve:
                    return error_response(str(ve), 400)

    return error_response(f"Component request route '{method} {path}' not found", 404)
