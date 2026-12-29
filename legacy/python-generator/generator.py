#!/usr/bin/env python3
"""
Booming AI PPT 生成器 - PPT Generation Module
Uses Minimax API to generate content and python-pptx to create PPT files.
"""

import argparse
import json
import os
import sys
import re

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE


# Theme color schemes
THEMES = {
    'business': {
        'primary': (102, 126, 234),    # #667EEA
        'secondary': (118, 75, 162),   # #764BA2
        'bg_header': (102, 126, 234),
        'text_header': (255, 255, 255),
        'text_title': (45, 55, 72),     # #2D3748
        'text_body': (113, 128, 150),   # #718096
        'bg_light': (248, 249, 250),    # #F8F9FA
    },
    'simple': {
        'primary': (52, 152, 219),     # #3498DB
        'secondary': (155, 89, 182),   # #9B59B6
        'bg_header': (52, 152, 219),
        'text_header': (255, 255, 255),
        'text_title': (44, 62, 80),     # #2C3E50
        'text_body': (127, 140, 141),   # #7F8C8D
        'bg_light': (245, 247, 250),    # #F5F7FA
    },
    'creative': {
        'primary': (253, 121, 168),     # #FD79A8
        'secondary': (255, 184, 77),    # #FFB84D
        'bg_header': (253, 121, 168),
        'text_header': (255, 255, 255),
        'text_title': (50, 50, 50),      # #323232
        'text_body': (100, 100, 100),   # #646464
        'bg_light': (255, 250, 250),    # #FFFAFB
    },
    'academic': {
        'primary': (52, 73, 94),        # #34495E
        'secondary': (189, 195, 199),    # #BDC3C7
        'bg_header': (52, 73, 94),
        'text_header': (255, 255, 255),
        'text_title': (44, 62, 80),      # #2C3E50
        'text_body': (98, 99, 104),      # #62636
        'bg_light': (255, 255, 255),     # #FFFFFF
    }
}


def generate_content(topic, style, pages, api_key):
    """Generate PPT content using Minimax API."""
    import urllib.request
    import urllib.error

    url = "https://api.minimax.chat/v1/text/chatcompletion_v2"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json"
    }

    prompt = f"""你是一个专业的PPT内容策划。请为以下主题创建一份{pages}页的演示文稿大纲。

主题：{topic}
风格：{style}

请以JSON格式输出，结构如下（不要包含任何其他文字）：
{{
  "title": "演示文稿主标题",
  "outline": [
    {{"page": 1, "title": "页面标题", "content": ["要点1", "要点2", "要点3"]}},
    ...
  ]
}}

要求：
- 第1页是封面，包含标题
- 第2页是目录
- 后面是内容页
- 内容要专业、有深度
- 输出纯JSON，不要有markdown代码块标记"""

    data = {
        "model": "MiniMax-Text-01",
        "messages": [
            {"role": "user", "content": prompt}
        ],
        "max_tokens": 4000,
        "temperature": 0.7
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(data).encode('utf-8'),
        headers=headers,
        method='POST'
    )

    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            result = json.loads(response.read().decode('utf-8'))
            content = result['choices'][0]['message']['content']
            # Extract JSON from response
            json_match = re.search(r'\{[\s\S]*\}', content)
            if json_match:
                return json.loads(json_match.group())
            else:
                raise ValueError("Failed to parse JSON from API response")
    except urllib.error.URLError as e:
        raise Exception(f"API请求失败: {str(e)}")


def create_ppt(content, output_path, style_theme):
    """Create PPT file using python-pptx."""
    theme = THEMES.get(style_theme, THEMES['business'])
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    # Title slide
    if len(content.get('outline', [])) > 0:
        first_slide = prs.slides.add_slide(prs.slide_layouts[6])  # Blank
        add_gradient_header(first_slide, theme, height_ratio=0.4)
        add_text_box(first_slide, content.get('title', '演示文稿'),
                    Inches(0.5), Inches(2.5), Inches(12.333), Inches(1.5),
                    font_size=44, bold=True, color=RGBColor(*theme['text_title']), align=PP_ALIGN.CENTER)
        add_text_box(first_slide, content.get('outline', [{}])[0].get('content', [''])[0] if content.get('outline') else '',
                    Inches(0.5), Inches(4.2), Inches(12.333), Inches(0.8),
                    font_size=20, color=RGBColor(*theme['text_body']), align=PP_ALIGN.CENTER)

    # Content slides
    for i, page_data in enumerate(content.get('outline', [])):
        if i == 0:
            continue  # Skip title page as we already added it

        slide = prs.slides.add_slide(prs.slide_layouts[6])
        add_gradient_header(slide, theme, height_ratio=0.25)

        # Page title
        title = page_data.get('title', f'第 {i+1} 页')
        add_text_box(slide, title,
                    Inches(0.5), Inches(0.8), Inches(12.333), Inches(0.8),
                    font_size=32, bold=True, color=RGBColor(*theme['text_title']))

        # Page number badge
        add_text_box(slide, f"{i+1}",
                    Inches(12.5), Inches(0.15), Inches(0.5), Inches(0.4),
                    font_size=12, color=RGBColor(*theme['text_header']), align=PP_ALIGN.CENTER)

        # Content
        content_list = page_data.get('content', [])
        y_pos = 2.0
        for item in content_list[:6]:
            bullet = "● " if isinstance(item, str) else f"◆ {item.get('text', '')}"
            add_text_box(slide, bullet,
                        Inches(1.0), Inches(y_pos), Inches(11.0), Inches(0.6),
                        font_size=18, color=RGBColor(*theme['text_body']))
            y_pos += 0.75

        # Decorative element
        add_decorative_shape(slide, theme)

    prs.save(output_path)
    return output_path


def add_gradient_header(slide, theme, height_ratio=0.25):
    """Add a gradient header bar to slide."""
    height = Inches(7.5 * height_ratio)
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE,
        Inches(0), Inches(0),
        Inches(13.333), height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = RGBColor(*theme['primary'])
    shape.line.fill.background()


def add_text_box(slide, text, left, top, width, height, font_size=14,
                bold=False, color=None, align=PP_ALIGN.LEFT):
    """Add a text box to slide."""
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = True
    p = tf.paragraphs[0]
    p.text = text
    p.font.size = Pt(font_size)
    p.font.bold = bold
    if color:
        p.font.color.rgb = color
    p.alignment = align
    return txBox


def add_decorative_shape(slide, theme):
    """Add a decorative shape to slide."""
    shape = slide.shapes.add_shape(
        MSO_SHAPE.OVAL,
        Inches(11.5), Inches(5.5),
        Inches(1.5), Inches(1.5)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = RGBColor(*[c for c in theme['primary']])
    shape.line.fill.background()


def main():
    parser = argparse.ArgumentParser(description='Booming AI PPT 生成器')
    parser.add_argument('--topic', required=True, help='PPT topic')
    parser.add_argument('--style', default='business', choices=['business', 'simple', 'creative', 'academic'])
    parser.add_argument('--pages', type=int, default=5, help='Number of pages')
    parser.add_argument('--api_key', required=True, help='Minimax API key')
    parser.add_argument('--output', default='./output', help='Output directory')

    args = parser.parse_args()

    print("正在生成内容...")
    content = generate_content(args.topic, args.style, args.pages, args.api_key)
    print(f"标题: {content.get('title', 'N/A')}")

    os.makedirs(args.output, exist_ok=True)
    safe_title = re.sub(r'[^\w\s一-鿿-]', '', content.get('title', 'presentation'))
    output_file = os.path.join(args.output, f"{safe_title}.pptx")

    print("正在创建 PPT 文件...")
    create_ppt(content, output_file, args.style)
    print(f"PPT 已保存: {output_file}")

    print("DONE:" + output_file)


if __name__ == '__main__':
    main()