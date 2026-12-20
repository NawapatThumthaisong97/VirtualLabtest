"""
POST /api/lab-image/{id}/uploaded  — หน้าเว็บแจ้งว่าอัปเสร็จ (ไม่ต้องรอ webhook)
POST /api/lab-image/{id}/rescan    — สแกนไฟล์เดิมใหม่หลังระบบล้ม
"""
import uuid

import pytest

from app.models.lab_image import ImageStatus, LabImage, ScanStatus

SIZE = 18 * 1024 * 1024


def _row(db, image_id) -> LabImage:
    db.expire_all()
    return db.get(LabImage, uuid.UUID(image_id))


@pytest.fixture
def uploaded(create_draft, fake_r2):
    """draft ที่ไฟล์ขึ้น R2 แล้ว แต่ backend ยังไม่รู้"""
    draft = create_draft()
    fake_r2.objects[draft["archiveKey"]] = (SIZE, "abc123")
    return draft


class TestConfirmUpload:
    """Web page reports a finished upload"""

    def test_queues_scan_with_values_from_r2(self, client, db, world, auth, uploaded):
        """Size and etag come from R2 and the scan is queued"""
        response = client.post(f"/api/lab-image/{uploaded['imageId']}/uploaded", headers=auth(world.owner))
        assert response.status_code == 200
        assert response.json()["data"]["scanStatus"] == "queued"
        image = _row(db, uploaded["imageId"])
        assert (image.archive_etag, image.archive_size_bytes, image.size_mb) == ("abc123", SIZE, 18)

    def test_repeat_does_not_restart_the_scan(self, client, db, world, auth, uploaded):
        """A second call while the scan runs changes nothing"""
        url = f"/api/lab-image/{uploaded['imageId']}/uploaded"
        client.post(url, headers=auth(world.owner))
        image = _row(db, uploaded["imageId"])
        image.scan_status, image.scan_attempts = ScanStatus.RUNNING, 1
        db.commit()
        assert client.post(url, headers=auth(world.owner)).json()["data"]["scanStatus"] == "running"
        assert _row(db, uploaded["imageId"]).scan_attempts == 1

    def test_file_not_in_r2_is_409(self, client, db, world, auth, create_draft):
        """Claiming an upload that never arrived does not start a scan"""
        draft = create_draft()
        response = client.post(f"/api/lab-image/{draft['imageId']}/uploaded", headers=auth(world.owner))
        assert response.status_code == 409
        assert _row(db, draft["imageId"]).scan_status is ScanStatus.NOT_STARTED


class TestRescan:
    """Scan the same file again"""

    def _finish(self, db, image_id, scan_status, status=ImageStatus.PENDING):
        image = _row(db, image_id)
        image.scan_status, image.status, image.scan_attempts = scan_status, status, 2
        db.commit()

    def test_error_goes_back_to_queue(self, client, db, world, auth, uploaded):
        """A scan that broke is queued again with a fresh attempt count"""
        self._finish(db, uploaded["imageId"], ScanStatus.ERROR)
        response = client.post(f"/api/lab-image/{uploaded['imageId']}/rescan", headers=auth(world.owner))
        assert response.status_code == 200
        image = _row(db, uploaded["imageId"])
        assert (image.scan_status, image.scan_attempts) == (ScanStatus.QUEUED, 0)

    @pytest.mark.parametrize(
        "scan_status, status",
        [(ScanStatus.FAILED, ImageStatus.PENDING), (ScanStatus.RUNNING, ImageStatus.PENDING), (ScanStatus.PASSED, ImageStatus.APPROVED)],
    )
    def test_other_states_are_409(self, client, db, world, auth, uploaded, scan_status, status):
        """Only a broken scan can be repeated"""
        self._finish(db, uploaded["imageId"], scan_status, status)
        response = client.post(f"/api/lab-image/{uploaded['imageId']}/rescan", headers=auth(world.owner))
        assert response.status_code == 409
        assert _row(db, uploaded["imageId"]).scan_status is scan_status

    def test_file_gone_is_409(self, client, db, world, auth, uploaded, fake_r2):
        """The file must still be in storage"""
        self._finish(db, uploaded["imageId"], ScanStatus.ERROR)
        fake_r2.objects.clear()
        assert client.post(f"/api/lab-image/{uploaded['imageId']}/rescan", headers=auth(world.owner)).status_code == 409


@pytest.mark.parametrize("action", ["uploaded", "rescan"])
class TestAccess:
    """Both actions follow the upload permission"""

    @pytest.mark.parametrize("who", ["outsider", "student"])
    def test_others_are_403(self, client, db, world, auth, uploaded, action, who):
        """Someone who does not teach the course is refused"""
        response = client.post(f"/api/lab-image/{uploaded['imageId']}/{action}", headers=auth(getattr(world, who)))
        assert response.status_code == 403
        assert _row(db, uploaded["imageId"]).scan_status is ScanStatus.NOT_STARTED

    def test_unknown_image_is_404(self, client, world, auth, action):
        """An image that does not exist"""
        assert client.post(f"/api/lab-image/{uuid.uuid4()}/{action}", headers=auth(world.owner)).status_code == 404
