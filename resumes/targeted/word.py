"""Generate editable, single-column Word copies with the PDF's section and link order."""
from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from docx.shared import Pt, Inches, RGBColor
import content as c
from layout import sections, reading_list

NAVY, BLUE, INK = '0F172A', '1D4ED8', '1E293B'


def element(tag, **props):
    e = OxmlElement('w:' + tag)
    for key, value in props.items():
        e.set(qn('w:' + key), str(value))
    return e


def write_docx(role, path, lead=10.8):
    doc = Document()
    doc.core_properties.author = c.NAME
    doc.core_properties.title = c.NAME + ' | Résumé'
    doc.core_properties.comments = ''
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Inches(8.5), Inches(11)
    sec.left_margin = sec.right_margin = Inches(.42)
    sec.top_margin = Inches(.36)
    sec.bottom_margin = Inches(.29)
    font = doc.styles['Normal'].font
    font.name, font.size = 'Calibri', Pt(9)
    font.color.rgb = RGBColor.from_string(INK)

    def row(before=0, after=0, height=lead, left=0, panel=False, line=False, rail=False):
        p = doc.add_paragraph()
        fmt = p.paragraph_format
        fmt.space_before, fmt.space_after = Pt(before), Pt(after)
        fmt.line_spacing = Pt(height)
        fmt.widow_control = False
        fmt.left_indent = Pt(left)
        fmt.tab_stops.add_tab_stop(Pt(550), WD_TAB_ALIGNMENT.RIGHT)
        props = p._p.get_or_add_pPr()
        borders = element('pBdr')
        if line:
            borders.append(element('bottom', val='single', sz=5, space=1, color='CBD5E1'))
        if panel or line or rail:
            borders.append(element('left', val='single', sz=14 if panel or line else 6,
                                   space=4, color=BLUE if panel or line else 'DBEAFE'))
        if len(borders):
            props.append(borders)
        if panel:
            props.append(element('shd', fill='F8FAFC'))
        return p

    def text(p, value, pt=9, bold=False, color=INK, url=None, italic=False):
        run = p.add_run(value)
        run.font.size, run.bold, run.italic = Pt(pt), bold, italic
        run.font.color.rgb = RGBColor.from_string(color)
        if url:
            link = element('hyperlink')
            link.set(qn('r:id'), p.part.relate_to(url, RT.HYPERLINK, is_external=True))
            link.append(run._r)
            p._p.append(link)

    def rich(p, value, pt=9):
        for i, part in enumerate(value.split('*')):
            text(p, part, pt, bool(i%2), NAVY if i%2 else INK)

    def badges(p, links):
        for label, url in links:
            text(p, '  [' + label + ']', 8, True, BLUE, url)

    def date(p, value):
        text(p, '\t' + value, 8.5, True, NAVY)

    p = row(height=22)
    text(p, c.NAME.upper(), 18, True, NAVY)
    for i, fields in enumerate(c.CONTACT):
        if i:
            p = row(height=11, after=1)
        text(p, '\t')
        for j, (label, url) in enumerate(fields):
            if j:
                text(p, '  |  ', 8)
            text(p, label, 8.5, False, NAVY, url)

    for kind, data in sections(role):
        if kind == 'heading':
            text(row(6, 4, 12, 6, line=True), data.upper(), 9.5, True, NAVY)
        elif kind == 'skills':
            for label, items in data:
                p = row(height=lead+.65, left=5, panel=True)
                p.paragraph_format.tab_stops.add_tab_stop(Pt(119))
                text(p, label + '\t', 8.5, True, NAVY)
                rich(p, items, 8.5)
        elif kind == 'entry':
            name, links, year = data
            p = row(2, 1, 12, 7, rail=True)
            text(p, name, 10, True, NAVY)
            badges(p, links)
            date(p, year)
        elif kind == 'meta':
            p = row(after=1, left=7, rail=True)
            text(p, data[0], 9, True, INK, italic=True)
            text(p, '\t' + data[1], 8.5)
        elif kind == 'bullets':
            for value, links in data:
                p = row(after=1.3, left=15)
                p.paragraph_format.first_line_indent = Pt(-8)
                p.paragraph_format.tab_stops.add_tab_stop(Pt(15))
                text(p, '•\t', 9, True, BLUE)
                rich(p, value)
                badges(p, links)
        elif kind == 'school':
            school, degree, dates = data
            p = row(2, 1, 12)
            text(p, school, 9.5, True, NAVY)
            text(p, ' — ' + degree)
            date(p, dates)
        elif kind == 'coursework':
            rich(row(after=.5), data, 8.5)
        elif kind == 'project-idea':
            rich(row(after=1, left=7, rail=True), data)
        elif kind == 'project-highlight':
            value, links = data
            p = row(after=1, left=7, rail=True)
            rich(p, value)
            badges(p, links)
        elif kind == 'books-card':
            p = row(left=7, panel=True, height=lead+1)
            rich(p, data, 8.5)
            p.add_run().add_break()
            for separator, title, url in reading_list():
                text(p, separator, 8.5)
                text(p, title, 8.5, color=BLUE if url else NAVY, url=url, italic=True)
            text(p, '.', 8.5)
        else:
            rich(row(left=7, panel=True, height=lead+1), data)
    doc.save(path)
