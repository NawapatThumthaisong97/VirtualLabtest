from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    event,
    inspect,
    select,
    update,
)
from sqlalchemy.dialects.postgresql import UUID, insert
from sqlalchemy.sql import func

from app.configs.db import Base
from app.models.user import User, UserRole


class Role(Base):
    __tablename__ = "roles"
    __table_args__ = (UniqueConstraint("role_name", name="uq_roles_role_name"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    role_name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, server_default="true")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    deleted_at = Column(DateTime(timezone=True), nullable=True)


class Permission(Base):
    __tablename__ = "permissions"
    __table_args__ = (
        UniqueConstraint(
            "resource_domain", "permission_name", name="uq_permissions_domain_name"
        ),
        Index("ix_permissions_resource_domain", "resource_domain"),
    )

    id = Column(Integer, primary_key=True, autoincrement=True)
    resource_domain = Column(String(100), nullable=False)
    permission_name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, server_default="true")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    deleted_at = Column(DateTime(timezone=True), nullable=True)


class UserRoleAssignment(Base):
    __tablename__ = "user_roles"
    __table_args__ = (Index("ix_user_roles_role_id", "role_id"),)

    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    )
    role_id = Column(
        Integer,
        ForeignKey("roles.id", ondelete="RESTRICT"),
        primary_key=True,
        nullable=False,
    )
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    deleted_at = Column(DateTime(timezone=True), nullable=True)


class RolePermission(Base):
    __tablename__ = "role_permissions"
    __table_args__ = (Index("ix_role_permissions_permission_id", "permission_id"),)

    role_id = Column(
        Integer,
        ForeignKey("roles.id", ondelete="RESTRICT"),
        primary_key=True,
        nullable=False,
    )
    permission_id = Column(
        Integer,
        ForeignKey("permissions.id", ondelete="RESTRICT"),
        primary_key=True,
        nullable=False,
    )
    is_seeded = Column(Boolean, nullable=False, server_default="false")
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    deleted_at = Column(DateTime(timezone=True), nullable=True)


# users.role -> roles.role_name
ROLE_NAMES = {UserRole.STUDENT: "Student", UserRole.INSTRUCTOR: "Instructor", UserRole.ADMIN: "Admin"}


def _as_user_role(value) -> UserRole:
    # หน้า /admin (SQLAdmin) ส่งมาเป็นชื่อ enum แบบ string
    return value if isinstance(value, UserRole) else UserRole[value]


@event.listens_for(User, "after_update")
def _sync_user_roles(mapper, connection, user: User) -> None:
    """users.role เปลี่ยน -> ถอด role เดิมใน user_roles แล้วให้ role ใหม่ ใน transaction เดียวกัน

    API ตรวจสิทธิ์จาก user_roles ถ้าแก้แค่ users.role สิทธิ์เดิมจะยังอยู่ ทำที่ระดับ model
    เพื่อให้ครอบทุกทางที่แก้ผ่าน ORM รวมทั้งหน้า /admin (UPDATE ด้วย SQL ตรง ๆ ไม่ผ่านตรงนี้)
    บันทึกโดย role เท่าเดิม = ไม่แตะ จะได้ไม่คืนสิทธิ์ที่ถูกถอนไว้
    """
    history = inspect(user).attrs.role.history
    if not history.added:
        return
    new_role = _as_user_role(history.added[0])
    if history.deleted and _as_user_role(history.deleted[0]) is new_role:
        return

    role_ids = dict(
        connection.execute(select(Role.role_name, Role.id).where(Role.role_name.in_(ROLE_NAMES.values()))).all()
    )
    new_role_id = role_ids.pop(ROLE_NAMES[new_role], None)
    connection.execute(
        update(UserRoleAssignment)
        .where(
            UserRoleAssignment.user_id == user.id,
            UserRoleAssignment.role_id.in_(role_ids.values()),
            UserRoleAssignment.deleted_at.is_(None),
        )
        .values(deleted_at=func.now())
    )
    if new_role_id is not None:
        connection.execute(
            insert(UserRoleAssignment)
            .values(user_id=user.id, role_id=new_role_id)
            .on_conflict_do_update(index_elements=["user_id", "role_id"], set_={"deleted_at": None})
        )
