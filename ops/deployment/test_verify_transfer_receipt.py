"""Offline transfer receipt regression; run with python3 -m unittest discover."""
import copy
import unittest
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path

spec = spec_from_file_location(
    "transfer_receipt", Path(__file__).with_name("verify-transfer-receipt.py")
)
policy = module_from_spec(spec)
spec.loader.exec_module(policy)


def fixture():
    original = {
        "repo": {
            "id": policy.REPOSITORY_ID,
            "owner_id": policy.OLD_OWNER_ID,
            "full_name": policy.OLD,
            "default_branch": "main",
            "visibility": "public",
        },
        "main": {"sha": "a" * 40, "protected": True},
        "releases": [{"id": 5, "tag_name": "v1", "assets": [
            {"id": 7, "name": "source.zip", "size": 39}
        ]}],
    }
    destination = copy.deepcopy(original)
    destination["repo"].update(full_name=policy.NEW, owner_id=policy.NEW_OWNER_ID)
    return original, destination


class TransferReceiptTests(unittest.TestCase):
    def test_exact_existing_repository_passes_metadata_check(self):
        self.assertTrue(all(policy.check(*fixture()).values()))

    def test_replacement_repository_with_matching_names_fails(self):
        before, after = fixture()
        before["repo"]["id"] = after["repo"]["id"] = 1179212753
        self.assertFalse(policy.check(before, after)["same approved repository ID"])

    def test_destination_owner_must_match(self):
        before, after = fixture()
        after["repo"]["owner_id"] = policy.OLD_OWNER_ID
        self.assertFalse(policy.check(before, after)["approved old and new owner IDs"])

    def test_protection_must_exist_before_and_after(self):
        before, after = fixture()
        before["main"]["protected"] = after["main"]["protected"] = False
        self.assertFalse(policy.check(before, after)["main protection unchanged"])

    def test_prior_release_asset_cannot_silently_change(self):
        before, after = fixture()
        after["releases"][0]["assets"][0]["size"] += 1
        self.assertFalse(policy.check(before, after)["prior releases and assets preserved"])

    def test_a_missing_snapshot_field_is_not_an_empty_success(self):
        before, after = fixture()
        del after["repo"]["owner_id"]
        with self.assertRaises(KeyError):
            policy.check(before, after)
