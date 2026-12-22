import unittest, tempfile, base64
from pathlib import Path
from unittest.mock import patch
import pymupdf
from backend.services import contradictions, memory
from backend.server import api


class ResearchTest(unittest.TestCase):
    def test_followup_intent(self):
        response = api(
            {},
            dict(
                op="ask",
                q="What should I return with it?",
                last={"q": "How long can I borrow a laptop?"},
                method="Learned",
                priority="Balanced",
                mode="Excerpts",
                k=5,
            ),
        )
        self.assertIn("charger", response["answer"])
        self.assertIn("carrying case", response["answer"])
        self.assertIn("laptop", response["search"])
        self.assertNotIn("30 days", response["answer"])

    def test_time(self):
        self.assertLess(
            contradictions.inference([("The lab opens at noon.", "The lab opens at 12 PM.")])[
                0
            ][0],
            0.3,
        )

    def test_session(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch("backend.library.ROOT", Path(tmp)),
            patch("backend.services.memory.Path", lambda _: Path(tmp)),
        ):
            self.run_session()

    def run_session(self):
        with pymupdf.open() as pdf:
            pdf.new_page()
            pdf.new_page().insert_text((45, 55), "Visitors are allowed inside the lab.")
            docs = [
                dict(name="Lab.pdf", data=base64.b64encode(pdf.tobytes()).decode()),
                dict(
                    name="Update.txt",
                    data=base64.b64encode(
                        b"Visitors are not allowed inside the lab."
                    ).decode(),
                ),
            ]
        s = {}
        info = api(s, dict(op="upload", size=100, overlap=20, files=docs, save=True))
        self.assertTrue(api(s, dict(op="scan"))["items"])
        self.assertIn("visitors", api(s, dict(op="graph"))["Lab.pdf"])
        r = api(
            s,
            dict(
                op="ask",
                q="Are visitors allowed inside the lab?",
                mode="Excerpts",
                priority="Balanced",
                method="Learned",
                remember=True,
                k=4,
            ),
        )
        self.assertIn("ML router", r["why"])
        s = {}
        info = api(s, dict(op="load", id=info["saved"][0][0]))
        self.assertEqual(info["history"][0]["q"], r["q"])
        self.assertIn("visitors", memory.follow("Are they allowed?", r))
        row = api(s, dict(op="preview", name="Lab.pdf"))[0]
        self.assertTrue(api(s, dict(op="page", row=row))["found"])
        self.assertFalse(api(s, dict(op="clear")))
        api(s, dict(op="remove", id=info["saved"][0][0]))


if __name__ == "__main__":
    unittest.main()
