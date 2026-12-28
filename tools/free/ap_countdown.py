"""The 14 AP exam countdowns: dates, exam sections and the twelve weeks (hq#2902).

Standard library only. make_pdfs.py draws one PDF per exam from this, tools/build_ap.py
writes the page, and tests/test_ap_countdown.py checks both.

Where the facts come from. Every exam date, session and section length below was read on
December 28, 2026 from College Board's own pages through web search limited to
collegeboard.org (the pages could not be opened directly that night). Each date appears on
the 2027 AP Exam Dates page and again on that exam's own page:
https://apcentral.collegeboard.org/exam-administration-ordering-scores/exam-dates
https://apcentral.collegeboard.org/courses/<ap>/exam
Read them again before reusing any of this for another year.
"""

from __future__ import annotations

from datetime import date, timedelta

CHECKED = date(2026, 12, 28)
DATES_URL = "https://apcentral.collegeboard.org/exam-administration-ordering-scores/exam-dates"
COURSES = "https://apcentral.collegeboard.org/courses/"
FOLDER = "ap-exam-2027-countdown"
DISCLAIMER = (
    "AP is a trademark registered by the College Board. {} not affiliated with, endorsed by, "
    "or connected to the College Board, the AP Program, or any other test maker."
)

# Shared rows. A tuple is (what the week is for, what to do).
START = ("Find your starting line", "Before you study, do 15 multiple-choice questions and one past free-response question on a timer. Sort every miss: K, M or T.")
START_ESSAY = ("Find your starting line", "Before you study, do 15 multiple-choice questions and write one past essay on a timer. Sort every miss: K, M or T.")
WEAK = ("Mixed practice on weak spots", "Read your miss list from the last two weeks. Do short timed sets on your two weakest topics, both kinds of question.")
REVIEW_PREVIEW = "Read the exam pages of the free Course and Exam Description. Try the free AP test preview in Bluebook."


def timed_mc(count: int, minutes: int, more: str = "") -> tuple[str, str]:
    return ("Timed practice 1: multiple choice", f"Sit {count} questions in {minutes} minutes{more}. Review every miss the same day and write down why.")


def timed_fr(what: str) -> tuple[str, str]:
    return ("Timed practice 2: free response", f"Sit {what}. Score your answers with the official scoring guidelines, point by point.")


def ap(slug, name, course, exam, session, typed, sections, weeks, timed=(9, 10), note="", extra=None):
    return dict(slug=slug, name=name, course=course, exam=date(2027, 5, exam), session=session, typed=typed,
                sections=sections, weeks=weeks, timed=timed, note=note, extra=extra or {})


# sections: (name, what is in it, minutes). typed: False means free response is handwritten on paper.
EXAMS = [
    ap("ap-human-geography", "AP Human Geography", "ap-human-geography", 3, 1, True,
       [("Multiple choice", "60 questions", 60), ("Free response", "3 questions", 75)],
       [START, ("The exam and map skills", REVIEW_PREVIEW + " Practice scale, patterns and diffusion."),
        ("Population and migration", "Read three population pyramids aloud: who lives here, and what comes next? Then do questions on this unit only."),
        ("Culture, language and religion", "Make a one-page sheet of terms, each with a real place. Then do one past free-response question."),
        ("Political geography", "Pick two borders in the news and explain each with course terms. Then do questions on boundaries and states."),
        ("Agriculture and rural land", "Redraw each land-use model from memory and say where it fails. Then do one past free-response question."),
        ("Cities and urban land", "Apply two city models to a city you know. Then do mixed questions, half from earlier units."),
        ("Development and industry", "Compare two countries on three development measures. Then do one past question with no source and one with two."),
        timed_mc(60, 60), timed_fr("3 past questions in 75 minutes"), WEAK]),
    ap("ap-biology", "AP Biology", "ap-biology", 3, 2, False,
       [("Multiple choice", "60 questions", 90), ("Free response", "2 long and 4 short questions", 90)],
       [START, ("The exam and science practices", REVIEW_PREVIEW + " Print the equations sheet."),
        ("Chemistry of life", "Explain water, the four macromolecules and enzymes with the book shut. Then do questions on this unit only."),
        ("Cells and energy", "Draw photosynthesis and respiration side by side and label what goes in and out. Then do one past free-response question."),
        ("Genetics and gene expression", "Follow one gene from DNA to trait, aloud. Then do inheritance problems and one past free-response question."),
        ("Evolution", "Explain natural selection using one real data set. Then do questions on evidence, trees and Hardy-Weinberg."),
        ("Ecology", "Sketch one food web and one population graph and say what changes each. Then do mixed questions, half from earlier units."),
        ("Data, math and free response", "Do four past questions that use a graph, a table or an experiment. Underline what the verb asks before you write."),
        timed_mc(60, 90), timed_fr("2 long and 4 short past questions in 90 minutes"), WEAK]),
    ap("ap-us-government", "AP U.S. Government and Politics", "ap-united-states-government-and-politics", 4, 1, True,
       [("Multiple choice", "55 questions", 80), ("Free response", "4 questions", 100)],
       [START, ("The exam and founding documents", REVIEW_PREVIEW + " List the required documents and read the first three."),
        ("The branches of government", "Follow one bill, one order and one court case through the system. Then do questions on this unit only."),
        ("Federalism", "Sort ten powers: national, state or shared. Say which required case fits. Then do one past free-response question."),
        ("Civil liberties and civil rights", "Make a card for each required case: facts, holding, reason. Then do questions on this unit only."),
        ("Beliefs and participation", "Read three polls or charts and write one claim from each. Then do a past question that uses data."),
        ("The required court cases", "Quiz yourself on every case with the cards face down. Then do one past question that compares two cases."),
        ("The argument essay", "Write one past argument essay using a required document. Then do mixed multiple choice, timed in short sets."),
        timed_mc(55, 80), timed_fr("4 past questions in 100 minutes"), WEAK],
       note="Four documents joined the required list for 2026-27: the Emancipation Proclamation, Federalist No. 39, the Gettysburg Address and ideas from The Wealth of Nations. Older lists leave them out."),
    ap("ap-english-literature", "AP English Literature and Composition", "ap-english-literature-and-composition", 5, 1, True,
       [("Multiple choice", "55 questions", 60), ("Free response", "3 essays", 120)],
       [START_ESSAY, ("The exam and essay rubric", REVIEW_PREVIEW + " Score two sample essays before you read their real scores."),
        ("Close reading: poetry", "Read one poem a day aloud. Name the speaker, the shift and one choice that matters. Then do one poetry set."),
        ("Close reading: prose", "Take a page of fiction. Say who tells it, what they leave out and how you know. Then do one prose set."),
        ("The literary argument", "Pick two novels or plays you know well. Plan answers to three past open prompts, one page each."),
        ("Your evidence bank", "For each book, write ten moments you can recall without it open, and what each one shows. Then write one past essay."),
        ("Multiple choice and pace", "Do sets of one passage in 12 minutes. Write down why each wrong answer was tempting."),
        ("Writing against the clock", "Write one past poetry essay and one past prose essay, 40 minutes each, on different days."),
        timed_mc(55, 60), ("Timed practice 2: free response", "Write a past poetry essay and a past prose essay back to back in 80 minutes. Score both with the official rubric."),
        ("All three essays", "Write three past essays in one 2-hour sitting. Notice what slips in the third one, and work on that.")]),
    ap("ap-physics-1", "AP Physics 1", "ap-physics-1", 5, 2, False,
       [("Multiple choice", "42 questions", 85), ("Free response", "4 questions", 95)],
       [START, ("Motion and graphs", "Walk a motion graph across the room, then sketch it. Do questions on this unit only. Read the exam pages in the Course and Exam Description."),
        ("Forces and Newton's laws", "Draw a free-body diagram before every problem, even easy ones. Then do one past free-response question."),
        ("Energy, power and fluids", "Use bar charts to track energy before you write an equation. Then do questions on energy and on fluids."),
        ("Momentum and collisions", "Say what is conserved, and why, before you calculate. Then do one past free-response question."),
        ("Rotation and torque", "Match each rotation idea to its straight-line twin. Then do mixed questions, half from earlier units."),
        ("Oscillations", "Compare a spring and a pendulum: what changes the period, and what does not? Then do questions on this unit only."),
        ("Explaining with evidence", "Do one past question of each of the four types. Write the reason in words before the numbers."),
        timed_mc(42, 85), timed_fr("4 past questions in 95 minutes"), WEAK],
       note="The multiple-choice section changed for May 2027, in its number of questions and its timing. Older practice papers show the old numbers."),
    ap("ap-world-history", "AP World History: Modern", "ap-world-history", 6, 1, True,
       [("Multiple choice", "55 questions", 55), ("Short answer", "3 questions", 40), ("Document-based question", "1 essay, with 15 minutes to read", 60), ("Long essay", "1 essay", 40)],
       [START_ESSAY, ("The exam and thinking skills", REVIEW_PREVIEW + " Read the rubrics for both essays."),
        ("Time periods and themes", "Draw one timeline of the whole course on one sheet. Add two events for each theme. Then do mixed multiple choice."),
        ("Comparing societies", "Compare two empires or regions: one real likeness, one real difference, and a reason for each. Then do one past short answer."),
        ("Short answer", "Do three past short-answer questions, about 13 minutes each. Name something specific in every part."),
        ("The document-based question", "Practice sourcing one document a day. Then plan two past questions and write one in full."),
        ("The long essay", "Plan three past prompts in ten minutes each. Write one in 40 minutes and score it with the rubric."),
        ("Multiple choice with sources", "Do sets of three or four questions on one map, image or text. Read the source line first."),
        timed_mc(55, 55), timed_fr("3 short answers in 40 minutes, then a document-based question in 60"),
        ("Both essays in one sitting", "Write a past document-based question and a past long essay in 100 minutes. Then fix the weaker one.")],
       note="Short-answer and long-essay questions changed for May 2027. All three short answers are required, and the long essay is one broad prompt. Older papers let students choose."),
    ap("ap-chemistry", "AP Chemistry", "ap-chemistry", 6, 2, False,
       [("Multiple choice", "60 questions", 90), ("Free response", "3 long and 4 short questions", 105)],
       [START, ("The exam and reference sheet", REVIEW_PREVIEW + " Print the periodic table and equations sheet and use them from now on."),
        ("Atoms and periodic trends", "Explain each trend with charge and distance, not with an arrow on the table. Then do questions on this unit only."),
        ("Bonding and shape", "Draw ten structures from their formulas. Give the shape, the polarity and the forces between molecules."),
        ("Reactions and stoichiometry", "Do five mole problems a day with units on every line. Then do one past free-response question."),
        ("Thermodynamics", "Say whether a process happens on its own, and why, before you calculate. Then do one past free-response question."),
        ("Kinetics", "Find a rate law from a data table, then check it against a mechanism. Then do mixed questions, half from earlier units."),
        ("Equilibrium, acids and bases", "Do one buffer, one titration curve and one equilibrium table each day. Then do one long past question."),
        timed_mc(60, 90), timed_fr("3 long and 4 short past questions in 105 minutes"), WEAK]),
    ap("ap-us-history", "AP U.S. History", "ap-united-states-history", 7, 1, True,
       [("Multiple choice", "55 questions", 55), ("Short answer", "3 questions", 40), ("Document-based question", "1 essay, with 15 minutes to read", 60), ("Long essay", "1 essay", 40)],
       [START_ESSAY, ("The exam and thinking skills", REVIEW_PREVIEW + " Read the rubrics for both essays."),
        ("Periods and themes", "Draw one timeline of the whole course on one sheet. Add two turning points for each period."),
        ("Working with sources", "Take one primary source a day. Say who made it, for whom, and why that matters."),
        ("The document-based question", "Plan two past questions: group the documents, then write the claim. Write one of them in full."),
        ("The long essay", "Plan three past prompts in ten minutes each. Write one in 40 minutes and score it with the rubric."),
        ("Short answer", "Do three past short-answer questions, about 13 minutes each. Name something specific in every part."),
        ("Multiple choice and a fast review", "Do one short set for each period. Give your weakest two periods the rest of the week."),
        ("Timed practice 1: Section I", "Sit 55 multiple-choice questions in 55 minutes, then 3 short answers in 40. Review every miss the same day."),
        timed_fr("a document-based question in 60 minutes, then a long essay in 40"), WEAK],
       note="Short-answer and long-essay questions changed for May 2027. All three short answers are required, and the long essay is one broad prompt. Older papers let students choose."),
    ap("ap-calculus-ab", "AP Calculus AB", "ap-calculus-ab", 10, 1, False,
       [("Multiple choice, no calculator", "29 questions", 62), ("Multiple choice, graphing calculator", "13 questions", 38), ("Free response, graphing calculator", "2 questions", 30), ("Free response, no calculator", "4 questions", 60)],
       [START, ("The exam and calculator rules", REVIEW_PREVIEW + " Practice the calculator skills it lists."),
        ("Limits and continuity", "Find each limit three ways: graph, table and algebra. Then do questions on this unit only, no calculator."),
        ("What a derivative means", "Do ten derivatives a day by hand. For one of them, say in words what the number tells you."),
        ("Using derivatives", "Do one motion, one related-rates and one optimization problem every session. Then do one past free-response question."),
        ("Integrals and the big theorem", "Explain the Fundamental Theorem with a picture, book shut. Then do questions on this unit only."),
        ("Accumulation and differential equations", "Do two past questions with a rate in and a rate out. Then do three separable equations."),
        ("Free response and partial credit", "Do one past question a day. Mark which line earned each point in the scoring guidelines."),
        ("Timed practice 1: multiple choice", "Sit 29 questions in 62 minutes without a calculator, then 13 in 38 minutes with one. Review every miss the same day."),
        timed_fr("2 past questions in 30 minutes with a calculator, then 4 in 60 without"), WEAK],
       note="The multiple-choice section changed for May 2027, in its number of questions and its timing. Older practice papers show the old numbers."),
    ap("ap-statistics", "AP Statistics", "ap-statistics", 11, 2, True,
       [("Multiple choice", "42 questions", 90), ("Free response", "4 questions", 90)],
       [START, ("The exam and calculator rules", REVIEW_PREVIEW + " Check your calculator against the current policy."),
        ("Describing data", "Describe one real graph a day: shape, center, spread, anything odd, in context. Then do questions on this unit only."),
        ("Samples and experiments", "Find three studies in the news. Say what each one can and cannot show. Then do one past free-response question."),
        ("Probability and random variables", "Draw a table or a tree before you use a formula. Then do questions on this unit only."),
        ("Sampling distributions", "Explain aloud why bigger samples vary less. Then do mixed questions, half from earlier units."),
        ("Confidence intervals", "Build one interval a day and say what it means in one plain sentence. Then do one past free-response question."),
        ("Hypothesis tests", "Before any numbers, name the test and check its conditions. Then do one past free-response question."),
        ("Writing free-response answers", "Do four past questions this week. Circle where you used the context, and add it where you did not."),
        timed_mc(42, 90), timed_fr("4 questions in 90 minutes")],
       timed=(10, 11),
       note="The course and exam were revised for 2026-27. Released papers through 2026 have six free-response questions, and May 2027 has four. Use the current Course and Exam Description for topics and samples."),
    ap("ap-english-language", "AP English Language and Composition", "ap-english-language-and-composition", 12, 1, True,
       [("Multiple choice", "45 questions", 60), ("Free response", "3 essays, with 15 minutes to read", 135)],
       [START_ESSAY, ("The exam and essay rubric", REVIEW_PREVIEW + " Score two sample essays before you read their real scores."),
        ("Reading the situation", "Read one opinion piece a day. Name the writer, the audience, the moment and the purpose in one line each."),
        ("How an argument is built", "Take a speech and mark three choices. For each, finish this: the writer does this so that the audience will..."),
        ("The rhetorical analysis essay", "Plan two past prompts. Write one in 40 minutes and score it with the rubric."),
        ("The synthesis essay", "Read a past source set in 15 minutes. Write your own claim first, then pick the sources that help or push back."),
        ("The argument essay", "Plan three past prompts using only what you know. Write one in 40 minutes and score it."),
        ("Multiple choice and pace", "Do short sets on a clock. Keep reading questions and writing questions on two separate miss lists."),
        timed_mc(45, 60), ("Timed practice 2: free response", "Read for 15 minutes, then write a past synthesis essay and a past analysis essay in 80. Score both with the rubric."),
        ("All three essays", "Write three past essays in one sitting of 2 hours 15 minutes. Notice what slips in the third one, and work on that.")]),
    ap("ap-spanish-language", "AP Spanish Language and Culture", "ap-spanish-language-and-culture", 13, 1, True,
       [("Project presentation", "3 minutes to prepare, 3 to speak", 6), ("Project questions", "4 answers, 40 seconds each", 3), ("Argumentative essay", "1 essay with print and audio", 55), ("Listening, multiple choice", "25 questions", 40), ("Reading, multiple choice", "30 questions", 40)],
       [("Find your starting line", "Before you study, do one reading set and one listening set, and record yourself speaking for two minutes. Sort every miss: K, M or T."),
        ("The exam and course project", REVIEW_PREVIEW + " Get the current project prompt from your teacher or coordinator."),
        ("Reading", "Read one real article in Spanish a day. Say the main idea in one sentence, then prove it with a line."),
        ("Listening", "Listen to three minutes of news or an interview twice a day. Take notes the first time, check them the second."),
        ("Project research and outline", "Choose your angle and find sources in Spanish. Write the outline in key words and phrases."),
        ("The argumentative essay", "Write one essay in 55 minutes from print and audio sources. Take a side, and use every source."),
        ("Speaking: project questions", "Have someone ask four new questions about your project. Record 40-second answers, each with one real detail."),
        ("Speaking: the presentation", "Prepare for 3 minutes and speak for 3, from key words only. Record it, listen, and do it again."),
        ("Timed practice 1: multiple choice", "Sit 25 listening questions in 40 minutes, then 30 reading questions in 40. Review every miss the same day."),
        ("Timed practice 2: speaking", "Do the presentation and four new questions back to back, recorded. Score them with the official scoring guidelines."),
        ("Questions, then the full essay", "Answer four project questions, then write a 55-minute essay straight after. Check that your outline is submitted.")],
       note="The exam changed for May 2027. Free response comes first, and the project tasks are new, so older papers do not match. Use the current Course and Exam Description.",
       extra={date(2027, 4, 30): "Project outline (the Personalized Project Reference) is due in the AP Digital Portfolio by 11:59 p.m. Eastern. Ask your coordinator early how you will submit it."}),
    ap("ap-environmental-science", "AP Environmental Science", "ap-environmental-science", 13, 2, True,
       [("Multiple choice", "80 questions", 90), ("Free response", "3 questions", 70)],
       [START, ("The exam and science practices", REVIEW_PREVIEW + " Read the three kinds of free-response question."),
        ("Ecosystems and energy", "Draw one food web and follow the energy, then follow carbon. Then do questions on this unit only."),
        ("Biodiversity and populations", "Do three growth problems by hand: percent change, growth rate and doubling time. Then do one past free-response question."),
        ("Earth systems and resources", "Explain soil, wind and seasons with one sketch each. Then do questions on this unit only."),
        ("Land and water use", "For four uses of land, write one harm and one realistic fix. Then do one past free-response question."),
        ("Energy, pollution and change", "Make one table of energy sources: how each works, what it costs the air, water and land. Then do mixed questions."),
        ("Data, math and free response", "Do one past question of each kind. Write every calculation with units, one step per line."),
        timed_mc(80, 90), timed_fr("3 past questions in 70 minutes"), WEAK]),
    ap("ap-psychology", "AP Psychology", "ap-psychology", 14, 2, True,
       [("Multiple choice", "75 questions", 90), ("Free response", "2 questions", 70)],
       [START, ("Biology of behavior", "Sketch a neuron and a brain and explain both aloud. Then do questions on this unit only. Read the exam pages in the Course and Exam Description."),
        ("Sensation and perception", "Try three illusions and explain each with a course term. Then do questions on this unit only."),
        ("Learning", "Find one example of each kind of conditioning at home, and label every part. Then do mixed questions."),
        ("Thinking and memory", "Test your own memory with a word list today and in three days. Explain the gap in course terms."),
        ("Development", "Make one table of stages and ages, then add a real example to each row. Then do questions on this unit only."),
        ("Personality and disorders", "Compare two theories on the same person from a story. Then do mixed questions, half from earlier units."),
        ("Social psychology and research", "Read one short study summary. Name the method, the variables and one limit. Then do one past article question."),
        timed_mc(75, 90), timed_fr("both kinds of past question in 70 minutes"), WEAK],
       note="The two free-response questions, article analysis and evidence-based, began with the May 2025 exam. Past questions from before 2025 are a different kind."),
]

REHEARSAL = "Sit the whole exam in one go, at the real start time, with a break. {} Then write one page: your order, your pace and what you do when stuck."
LAST_DAYS = "Short daily review from your own miss list. Nothing new. Ask your coordinator where to be, when, and what to bring. Sleep."


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def plan(p: dict) -> dict:
    """Twelve Monday to Sunday weeks. Week 12 ends on the last Sunday that leaves two clear
    days or more before the exam, so the rehearsal Saturday is never right before it."""
    end = monday(p["exam"]) - timedelta(days=1)
    if p["exam"].weekday() < 2:  # a Monday or Tuesday exam
        end -= timedelta(days=7)
    start = end - timedelta(days=83)
    weeks = [(start + timedelta(days=7 * n), start + timedelta(days=7 * n + 6)) for n in range(12)]
    return {
        "start": start,
        "weeks": weeks,
        "timed": [weeks[n - 1][0] + timedelta(days=5) for n in p["timed"]],
        "rehearsal": weeks[11][0] + timedelta(days=5),
        "last": (end + timedelta(days=1), p["exam"] - timedelta(days=1)),
    }


def rows(p: dict) -> list[tuple[str, str]]:
    how = "Type your answers." if p["typed"] else "Handwrite the free response."
    if p["slug"] == "ap-spanish-language":
        how = "Type the essay and record the speaking."
    return [*p["weeks"], ("Full rehearsal", REHEARSAL.format(how))]


def file_name(p: dict) -> str:
    return f"{p['slug']}-2027-countdown"


def short(day: date, weekday: bool = False) -> str:
    return (day.strftime("%a, ") if weekday else "") + f"{day.strftime('%b')} {day.day}"


def long(day: date) -> str:
    return f"{day.strftime('%A, %B')} {day.day}"


def session(p: dict) -> str:
    return "Session 1, morning" if p["session"] == 1 else "Session 2, afternoon"


def usual_start(p: dict) -> str:
    return "8 a.m." if p["session"] == 1 else "12 p.m."


def clock(minutes: int) -> str:
    hours, rest = divmod(minutes, 60)
    parts = [f"{hours} hour{'s' if hours > 1 else ''}"] if hours else []
    return " ".join(parts + ([f"{rest} minutes"] if rest or not hours else []))
