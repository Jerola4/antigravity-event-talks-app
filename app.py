import os
import re
import xml.etree.ElementTree as ET
import requests
from flask import Flask, render_template, jsonify

app = Flask(__name__)

def clean_html_to_text(html_str):
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html_str)
    # Replace common HTML entities
    text = text.replace('&nbsp;', ' ').replace('&lt;', '<').replace('&gt;', '>').replace('&amp;', '&').replace('&quot;', '"').replace('&#39;', "'")
    # Collapse multiple whitespaces
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_bigquery_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        xml_content = response.content
    except Exception as e:
        return {"error": f"Failed to fetch feed: {str(e)}", "entries": []}
    
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as e:
        return {"error": f"XML Parse Error: {str(e)}", "entries": []}
        
    # Atom Namespace mapping
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    for entry_el in root.findall('atom:entry', ns):
        title_el = entry_el.find('atom:title', ns)
        updated_el = entry_el.find('atom:updated', ns)
        
        # Link finding
        link_url = ""
        link_els = entry_el.findall('atom:link', ns)
        for link in link_els:
            if link.attrib.get('rel') == 'alternate' or not link_url:
                link_url = link.attrib.get('href', '')
                
        content_el = entry_el.find('atom:content', ns)
        
        date_str = title_el.text.strip() if title_el is not None and title_el.text else "Unknown Date"
        updated_str = updated_el.text.strip() if updated_el is not None and updated_el.text else ""
        content_html = content_el.text if content_el is not None and content_el.text else ""
        
        # Parse content_html to separate individual updates (Feature, Issue, Deprecation, etc.)
        sub_updates = []
        if content_html:
            # We split the html using the <h3>...</h3> headers
            parts = re.split(r'<h3>(.*?)</h3>', content_html)
            if len(parts) > 1:
                # The split results in: [text_before, header1, body1, header2, body2, ...]
                for i in range(1, len(parts), 2):
                    header = parts[i].strip()
                    body = parts[i+1].strip() if i+1 < len(parts) else ""
                    sub_updates.append({
                        "type": header,
                        "html": body,
                        "text": clean_html_to_text(body)
                    })
            else:
                # No headers, treat the entire block as one general update
                sub_updates.append({
                    "type": "General",
                    "html": content_html,
                    "text": clean_html_to_text(content_html)
                })
        else:
            sub_updates.append({
                "type": "General",
                "html": "<p>No update description details provided.</p>",
                "text": "No update description details provided."
            })
            
        entries.append({
            "date": date_str,
            "updated": updated_str,
            "link": link_url,
            "updates": sub_updates
        })
        
    return {"entries": entries}

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    data = parse_bigquery_release_notes()
    return jsonify(data)

if __name__ == '__main__':
    # Running on port 5000 by default
    app.run(host='0.0.0.0', port=5000, debug=True)
