function makeMarkdown(data) {
  const lines = [];
  lines.push(`# ${data.title}`);
  lines.push('');
  lines.push(`- Source: ${data.source_url}`);
  lines.push(`- Conversation ID: ${data.conversation_id || 'none'}`);
  lines.push(`- Exported at: ${data.exported_at}`);
  lines.push(`- Message count: ${data.message_count}`);
  if (data.archive_mode) lines.push(`- Archive mode: ${data.archive_mode}`);
  if (data.archive_id) lines.push(`- Archive ID: ${data.archive_id}`);
  if (Number.isFinite(data.anchor_turn)) lines.push(`- Anchor turn: ${data.anchor_turn}`);
  if (data.anchor_message_id) lines.push(`- Anchor message ID: ${data.anchor_message_id}`);
  if (data.branch_marker_text) lines.push(`- Branch marker: ${data.branch_marker_text.replace(/\s+/g, ' ').trim()}`);
  lines.push('');

  data.messages.forEach((m, i) => {
    const turn = Number.isFinite(m.turn_index) ? ` · turn ${m.turn_index}` : '';
    lines.push(`## ${String(i + 1).padStart(4, '0')} — ${m.role.toUpperCase()}${turn}`);
    lines.push('');
    lines.push(m.content_markdown || m.content_text);
    lines.push('');
  });

  return lines.join('\n');
}


function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHref(href) {
  try {
    const u = new URL(href, 'https://chatgpt.com/');
    if (!['http:', 'https:', 'mailto:'].includes(u.protocol)) return null;
    return u.href;
  } catch {
    return null;
  }
}

function inlineMarkdownToOdt(text) {
  const src = String(text || '');
  let out = '';
  let i = 0;

  const emitPlain = (value) => {
    if (!value) return;
    const escaped = escapeXml(value).replace(/\n/g, '<text:line-break/>');
    out += escaped;
  };

  while (i < src.length) {
    if (src.startsWith('**', i)) {
      const end = src.indexOf('**', i + 2);
      if (end !== -1) {
        out += `<text:span text:style-name="BoldText">${escapeXml(src.slice(i + 2, end))}</text:span>`;
        i = end + 2;
        continue;
      }
    }

    if (src[i] === '`') {
      const end = src.indexOf('`', i + 1);
      if (end !== -1) {
        out += `<text:span text:style-name="CodeText">${escapeXml(src.slice(i + 1, end))}</text:span>`;
        i = end + 1;
        continue;
      }
    }

    if (src[i] === '[') {
      const close = src.indexOf('](', i + 1);
      if (close !== -1) {
        const end = src.indexOf(')', close + 2);
        if (end !== -1) {
          const label = src.slice(i + 1, close);
          const href = safeHref(src.slice(close + 2, end));
          if (href) {
            out += `<text:a xlink:type="simple" xlink:href="${escapeXml(href)}">${escapeXml(label)}</text:a>`;
            i = end + 1;
            continue;
          }
        }
      }
    }

    if (src[i] === '*' && src[i + 1] !== '*') {
      const end = src.indexOf('*', i + 1);
      if (end !== -1) {
        out += `<text:span text:style-name="ItalicText">${escapeXml(src.slice(i + 1, end))}</text:span>`;
        i = end + 1;
        continue;
      }
    }

    let next = src.length;
    for (const token of ['**', '`', '[', '*']) {
      const pos = src.indexOf(token, i + 1);
      if (pos !== -1) next = Math.min(next, pos);
    }
    emitPlain(src.slice(i, next));
    i = next;
  }

  return out;
}

function markdownToOdtBlocks(markdown) {
  const lines = String(markdown || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let paragraph = [];
  let listItems = [];
  let inCode = false;
  let codeLines = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join('\n').trim();
    if (text) blocks.push(`<text:p text:style-name="BodyText">${inlineMarkdownToOdt(text)}</text:p>`);
    paragraph = [];
  };

  const flushList = () => {
    if (!listItems.length) return;
    blocks.push(`<text:list text:style-name="BulletList">${listItems.map(item => `<text:list-item><text:p text:style-name="BodyText">${inlineMarkdownToOdt(item)}</text:p></text:list-item>`).join('')}</text:list>`);
    listItems = [];
  };

  const flushCode = () => {
    if (!codeLines.length) return;
    blocks.push(`<text:p text:style-name="CodeBlock">${escapeXml(codeLines.join('\n')).replace(/\n/g, '<text:line-break/>')}</text:p>`);
    codeLines = [];
  };

  for (const rawLine of lines) {
    const line = rawLine ?? '';
    if (/^```/.test(line.trim())) {
      if (inCode) {
        flushCode();
        inCode = false;
      } else {
        flushParagraph();
        flushList();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(6, heading[1].length);
      blocks.push(`<text:h text:outline-level="${level}" text:style-name="ContentHeading${level}">${inlineMarkdownToOdt(heading[2].trim())}</text:h>`);
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      blocks.push(`<text:p text:style-name="QuoteText">${inlineMarkdownToOdt(quote[1])}</text:p>`);
      continue;
    }

    const bullet = line.match(/^\s*[-*+]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      listItems.push(bullet[1]);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  if (inCode) flushCode();
  flushParagraph();
  flushList();
  return blocks.join('');
}

function makeOdtContentXml(data) {
  const body = [];
  body.push(`<text:h text:outline-level="1" text:style-name="DocumentTitle">${escapeXml(data.title)}</text:h>`);
  body.push(`<text:p text:style-name="MetaText">Source: ${escapeXml(data.source_url)}</text:p>`);
  body.push(`<text:p text:style-name="MetaText">Conversation ID: ${escapeXml(data.conversation_id || 'none')}</text:p>`);
  body.push(`<text:p text:style-name="MetaText">Exported at: ${escapeXml(data.exported_at)}</text:p>`);
  body.push(`<text:p text:style-name="MetaText">Message count: ${data.message_count}</text:p>`);

  data.messages.forEach((m, i) => {
    const turn = Number.isFinite(m.turn_index) ? ` · turn ${m.turn_index}` : '';
    const style = m.role === 'user' ? 'UserHeader' : m.role === 'assistant' ? 'AssistantHeader' : 'OtherHeader';
    body.push(`<text:h text:outline-level="2" text:style-name="${style}">${escapeXml(`${String(i + 1).padStart(4, '0')} — ${m.role.toUpperCase()}${turn}`)}</text:h>`);
    body.push(markdownToOdtBlocks(m.content_markdown || m.content_text));
  });

  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content
xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
xmlns:xlink="http://www.w3.org/1999/xlink"
office:version="1.3">
<office:automatic-styles>
  <style:style style:name="DocumentTitle" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.25in"/><style:text-properties fo:font-size="20pt" fo:font-weight="bold"/></style:style>
  <style:style style:name="MetaText" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.04in"/><style:text-properties fo:font-size="9pt" fo:color="#666666"/></style:style>
  <style:style style:name="UserHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in" fo:padding="0.05in" fo:background-color="#F2F2F2"/><style:text-properties fo:font-size="13pt" fo:font-weight="bold"/></style:style>
  <style:style style:name="AssistantHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="13pt" fo:font-weight="bold"/></style:style>
  <style:style style:name="OtherHeader" style:family="paragraph"><style:paragraph-properties fo:margin-top="0.28in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="12pt" fo:font-weight="bold"/></style:style>
  <style:style style:name="BodyText" style:family="paragraph"><style:paragraph-properties fo:margin-bottom="0.10in" fo:line-height="115%"/><style:text-properties fo:font-size="11pt"/></style:style>
  <style:style style:name="QuoteText" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.25in" fo:border-left="0.03in solid #999999" fo:padding-left="0.12in" fo:margin-bottom="0.10in"/><style:text-properties fo:font-size="11pt" fo:font-style="italic" fo:color="#444444"/></style:style>
  <style:style style:name="CodeBlock" style:family="paragraph"><style:paragraph-properties fo:margin-left="0.15in" fo:margin-right="0.15in" fo:padding="0.08in" fo:background-color="#F5F5F5" fo:margin-bottom="0.10in"/><style:text-properties fo:font-family="monospace" fo:font-size="9pt"/></style:style>
  <style:style style:name="BoldText" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style>
  <style:style style:name="ItalicText" style:family="text"><style:text-properties fo:font-style="italic"/></style:style>
  <style:style style:name="CodeText" style:family="text"><style:text-properties fo:font-family="monospace" fo:background-color="#F5F5F5"/></style:style>
  ${[1,2,3,4,5,6].map(n => `<style:style style:name="ContentHeading${n}" style:family="paragraph"><style:paragraph-properties fo:margin-top="${n <= 2 ? '0.20in' : '0.14in'}" fo:margin-bottom="0.08in"/><style:text-properties fo:font-size="${[18,16,14,13,12,11][n-1]}pt" fo:font-weight="bold"/></style:style>`).join('')}
  <text:list-style style:name="BulletList"><text:list-level-style-bullet text:level="1" text:bullet-char="•"><style:list-level-properties text:space-before="0.25in" text:min-label-width="0.20in"/></text:list-level-style-bullet></text:list-style>
</office:automatic-styles>
<office:body><office:text>${body.join('')}</office:text></office:body>
</office:document-content>`;
}

function makeOdtStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-styles
 xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"
 xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"
 xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0"
 office:version="1.3">
 <office:styles>
<style:default-style style:family="paragraph"><style:paragraph-properties fo:orphans="2" fo:widows="2"/><style:text-properties fo:font-size="11pt"/></style:default-style>
 </office:styles>
</office:document-styles>`;
}

function makeOdtMetaXml(data) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<office:document-meta
 xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0"
 office:version="1.3">
 <office:meta><dc:title>${escapeXml(data.title)}</dc:title><meta:creation-date>${escapeXml(data.exported_at)}</meta:creation-date><meta:generator>ChatGPT Conversation Archiver v0.6.0</meta:generator></office:meta>
</office:document-meta>`;
}

function makeOdtManifestXml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest:manifest
 xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"
 manifest:version="1.3">
 <manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.text"/>
 <manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>
 <manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>
</manifest:manifest>`;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function le16(value) {
  const a = new Uint8Array(2);
  new DataView(a.buffer).setUint16(0, value, true);
  return a;
}

function le32(value) {
  const a = new Uint8Array(4);
  new DataView(a.buffer).setUint32(0, value >>> 0, true);
  return a;
}

function concatBytes(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

function dosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const time = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((Math.floor(date.getSeconds() / 2)) & 31);
  const day = ((year - 1980) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
  return { time, date: day };
}

function makeStoredZip(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const stamp = dosDateTime(new Date());

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : encoder.encode(entry.data || '');
    const crc = crc32(dataBytes);
    const localHeader = concatBytes([
      le32(0x04034b50), le16(20), le16(0x0800), le16(0), le16(stamp.time), le16(stamp.date),
      le32(crc), le32(dataBytes.length), le32(dataBytes.length), le16(nameBytes.length), le16(0), nameBytes
    ]);
    localParts.push(localHeader, dataBytes);

    const centralHeader = concatBytes([
      le32(0x02014b50), le16(20), le16(20), le16(0x0800), le16(0), le16(stamp.time), le16(stamp.date),
      le32(crc), le32(dataBytes.length), le32(dataBytes.length), le16(nameBytes.length), le16(0), le16(0),
      le16(0), le16(0), le32(0), le32(offset), nameBytes
    ]);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const central = concatBytes(centralParts);
  const end = concatBytes([
    le32(0x06054b50), le16(0), le16(0), le16(entries.length), le16(entries.length),
    le32(central.length), le32(offset), le16(0)
  ]);
  return concatBytes([...localParts, central, end]);
}

function makeOdtBlob(data) {
  const encoder = new TextEncoder();
  const entries = [
    { name: 'mimetype', bytes: encoder.encode('application/vnd.oasis.opendocument.text') },
    { name: 'content.xml', data: makeOdtContentXml(data) },
    { name: 'styles.xml', data: makeOdtStylesXml() },
    { name: 'meta.xml', data: makeOdtMetaXml(data) },
    { name: 'META-INF/manifest.xml', data: makeOdtManifestXml() }
  ];
  return new Blob([makeStoredZip(entries)], { type: 'application/vnd.oasis.opendocument.text' });
}

globalThis.CGAExport = { makeMarkdown, makeOdtBlob };
