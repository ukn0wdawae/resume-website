"""One set of sections for both the reference-style PDF and editable Word file."""
from html import escape
import re
import content as c


def sections(role):
    yield 'heading', 'Summary'
    yield 'summary-box', role['summary']
    yield 'heading', 'Technical Skills'
    yield 'skills', role['skills']
    yield 'heading', 'Experience'
    yield 'entry', (c.EMPLOYER, [], c.TENURE)
    yield 'meta', (c.POSITION, c.LOCATION)
    yield 'bullets', role['work']
    yield 'heading', 'Projects'
    for name, date, links, intro, points in role['projects']:
        yield 'entry', (name, links, date)
        yield 'project-idea', intro
        yield 'bullets', [(p, []) for p in points]
    if role.get('project_highlight'):
        text, slug = role['project_highlight']
        yield 'project-highlight', (text, [('Portfolio', c.DETAIL + slug)])
    yield 'heading', 'Education'
    for i, school in enumerate(c.EDUCATION):
        yield 'school', school
        if i == 0:
            yield 'coursework', '*Coursework* — ' + role['courses']
    yield 'heading', 'Hobbies & Reading'
    yield 'books-card', c.HOBBIES


def reading_list():
    for i, (title, url) in enumerate(c.READING):
        separator = '' if i == 0 else ', and ' if i == len(c.READING) - 1 else ', '
        yield separator, title, url


def rich(value):
    assert value.count('*') % 2 == 0
    # Keep measurements together when a line wraps near the right margin.
    value = re.sub(r'(?<=\d) (?=(?:m|cm|ms|µs|kg|Hz|seconds|minutes|hours)\b)', '\u00a0', value)
    return ''.join(f'<strong>{escape(s)}</strong>' if i % 2 else escape(s)
                   for i, s in enumerate(value.split('*')))


def badge(links):
    return ''.join(f' <a class="badge-link" href="{escape(url)}">[{label}]</a>' for label, url in links)


def html(role):
    lines = ['<!doctype html><html lang="en"><meta charset="UTF-8">',
             f'<title>{c.NAME} | Résumé</title><body><main class="page"><header>',
             f'<div class="brand"><h1>{c.NAME.upper()}</h1></div><div class="contact">']
    for row in c.CONTACT:
        fields = []
        for name, url in row:
            cls = 'mono-handle' if url == c.GH else ''
            fields.append(f'<a href="{escape(url)}" class="{cls}">{escape(name)}</a>' if url else escape(name))
        lines.append('<div class="contact-line">' + '<span class="sep">|</span>'.join(fields) + '</div>')
    lines.append('</div></header>')
    for kind, data in sections(role):
        if kind == 'heading':
            if data != 'Summary':
                lines.append('</section>')
            lines.append(f'<section><h2>{escape(data)}</h2>')
        elif kind == 'skills':
            lines.append('<div class="skills-grid">')
            for group, items in data:
                lines.append(f'<div class="skill-row"><div class="skill-cat">{escape(group)}</div>'
                             f'<div class="skill-items">{rich(items)}</div></div>')
            lines.append('</div>')
        elif kind == 'entry':
            name, links, date = data
            lines.append(f'<article class="entry"><div class="entry-head"><h3 class="entry-title">{escape(name)}{badge(links)}</h3>'
                         f'<span class="entry-date">{date}</span></div>')
        elif kind == 'meta':
            lines.append(f'<div class="entry-meta"><span class="entry-role">{escape(data[0])}</span><span class="entry-loc">{escape(data[1])}</span></div>')
        elif kind == 'bullets':
            lines.append('<ul class="bullets">')
            for value, links in data:
                lines.append(f'<li><span class="dot">•</span> {rich(value)}{badge(links)}</li>')
            lines.append('</ul></article>')
        elif kind == 'school':
            school, degree, dates = data
            lines.append(f'<div class="entry-head" style="margin-top:4px"><div><strong class="entry-title">{escape(school)}</strong>'
                         f'<span class="entry-sub-inline"> — {escape(degree)}</span></div><span class="entry-date">{dates}</span></div>')
        elif kind == 'project-highlight':
            text, links = data
            lines.append(f'<p class="project-idea">{rich(text)}{badge(links)}</p>')
        elif kind == 'books-card':
            card = f'<p class="books-card">{rich(data)}<br>'
            for separator, title, url in reading_list():
                book = f'<em>{escape(title)}</em>'
                if url:
                    book = f'<a href="{escape(url)}">{book}</a>'
                card += separator + book
            lines.append(card + '.</p>')
        else:
            lines.append(f'<p class="{kind}">{rich(data)}</p>')
    return '\n'.join(lines) + '</section></main></body></html>'
