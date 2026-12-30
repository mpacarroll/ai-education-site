# Pins for the blog posts

70 Pinterest pins, two for each of 35 posts: `listing-posts.csv` (32), `january-course-posts.csv` (12) and `exam-study-plans.csv` (26, hq#3047). **All are on hold.** None may be posted until its article answers on homeschoolaitutor.com. They have no dates yet.

- See them all: [`contact-sheet-listing-posts.jpg`](./contact-sheet-listing-posts.jpg), [`contact-sheet-january-course-posts.jpg`](./contact-sheet-january-course-posts.jpg) and [`contact-sheet-exam-study-plans.jpg`](./contact-sheet-exam-study-plans.jpg).
- The words on each picture are in `pictures.json`. After changing one, run `python3 tools/pins/draw_pins.py <pin_id>`. It redraws the picture, the contact sheets and the alt text.
- `tests/test_pin_pictures.py` fails when a picture says something its article does not, so a changed article may need a redrawn pin.
- **Exam pins that go out of date:** `ep05` (ACT, after March 5, 2027), `ep17` and `ep18` (LSAT, after April 29), `ep25` (AP Spanish, after April 30), `ep23` and `ep24` (AP Government, after May 4), `ep26` (AP Spanish, after May 13). Do not post one after its date.
- The exam pins name a Pinterest board, "Exam Study Plans", that has to be made first.
