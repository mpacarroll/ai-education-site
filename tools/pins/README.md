# Pins for the blog posts

44 Pinterest pins, two for each of 22 posts: `listing-posts.csv` (32) and `january-course-posts.csv` (12). **All are on hold.** None may be posted until its article answers on homeschoolaitutor.com. They have no dates yet.

- See them all: [`contact-sheet-listing-posts.jpg`](./contact-sheet-listing-posts.jpg) and [`contact-sheet-january-course-posts.jpg`](./contact-sheet-january-course-posts.jpg).
- The words on each picture are in `pictures.json`. After changing one, run `python3 tools/pins/draw_pins.py <pin_id>`. It redraws the picture, the contact sheets and the alt text.
- `tests/test_pin_pictures.py` fails when a picture says something its article does not, so a changed article may need a redrawn pin.
