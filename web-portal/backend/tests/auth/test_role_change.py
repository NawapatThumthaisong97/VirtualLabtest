"""
เปลี่ยน role ของ user แล้วสิทธิ์จริง (user_roles) ต้องเปลี่ยนตามทันที
"""
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.configs.db import get_db
from app.middlewares.admin_auth import AdminAuth
from app.models.rbac import Role, UserRoleAssignment
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository
from app.seeds.rbac_seed import RBACSeeder
from app.services.auth_service import AuthService

ADMIN_ONLY = "/api/v1/admin/bookings"


@pytest.fixture
def client(db, monkeypatch):
    from app.main import UserAdmin, app

    async def signed_in(self, request):
        return True

    # หน้า /admin เปิด session เอง ให้ใช้ connection เดียวกับเทสจะได้ rollback ตอนจบ
    monkeypatch.setattr(
        UserAdmin, "session_maker",
        sessionmaker(bind=db.connection(), join_transaction_mode="create_savepoint"),
    )
    monkeypatch.setattr(AdminAuth, "authenticate", signed_in)
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app, follow_redirects=False)
    app.dependency_overrides.clear()


@pytest.fixture
def make_user(db):
    def _make(role):
        user = User(email=f"{uuid.uuid4().hex}@dome.tu.ac.th", name="Someone", role=role)
        db.add(user)
        db.commit()
        RBACSeeder(db).seed()
        return user
    return _make


@pytest.fixture
def status(client, db):
    def _status(user):
        token = AuthService(db, UserRepository(db)).create_access_token(user)
        return client.get(ADMIN_ONLY, headers={"Authorization": f"Bearer {token}"}).status_code
    return _status


def active_roles(db, user):
    rows = db.query(Role.role_name).join(UserRoleAssignment, UserRoleAssignment.role_id == Role.id).filter(
        UserRoleAssignment.user_id == user.id, UserRoleAssignment.deleted_at.is_(None))
    return {name for (name,) in rows}


def save_in_admin_page(client, db, user, **changes):
    form = {"email": user.email, "name": user.name, "role": user.role.name,
            "created_at": user.created_at.strftime("%Y-%m-%d %H:%M:%S"), "save": "Save", **changes}
    response = client.post(f"/admin/user/edit/{user.id}", data=form)
    assert response.status_code == 302, response.text
    db.expire_all()


class TestRoleChange:
    """Changing users.role moves the real permissions with it"""

    @pytest.mark.parametrize("new_role", [UserRole.STUDENT, UserRole.INSTRUCTOR])
    def test_demoted_in_admin_page_loses_admin_api(self, client, db, make_user, status, new_role):
        """Admin demoted in /admin is refused by admin APIs at once, also after a re-seed"""
        user = make_user(UserRole.ADMIN)
        assert status(user) == 200
        save_in_admin_page(client, db, user, role=new_role.name)
        assert user.role is new_role
        assert status(user) == 403
        RBACSeeder(db).seed()
        assert status(user) == 403
        assert active_roles(db, user) == {new_role.value.capitalize()}

    def test_promote_and_demote_again(self, db, make_user, status):
        """Going back to an earlier role reuses its revoked row"""
        user = make_user(UserRole.STUDENT)
        for role, expected in ((UserRole.ADMIN, 200), (UserRole.STUDENT, 403), (UserRole.ADMIN, 200)):
            user.role = role
            db.commit()
            assert status(user) == expected
            assert active_roles(db, user) == {role.value.capitalize()}

    def test_saving_without_role_change_keeps_revoked_role_revoked(self, client, db, make_user, status):
        """Editing only the name does not give back a revoked role"""
        user = make_user(UserRole.ADMIN)
        db.query(UserRoleAssignment).filter_by(user_id=user.id).update({"deleted_at": user.created_at})
        db.commit()
        save_in_admin_page(client, db, user, name="Renamed")
        assert user.name == "Renamed"
        assert status(user) == 403

    def test_other_users_and_custom_roles_untouched(self, db, make_user):
        """Only the changed user's Student / Instructor / Admin rows move"""
        user, other = make_user(UserRole.ADMIN), make_user(UserRole.ADMIN)
        custom = Role(role_name="Auditor")
        db.add(custom)
        db.flush()
        db.add(UserRoleAssignment(user_id=user.id, role_id=custom.id))
        db.commit()
        user.role = UserRole.STUDENT
        db.commit()
        assert active_roles(db, user) == {"Student", "Auditor"}
        assert active_roles(db, other) == {"Admin"}
