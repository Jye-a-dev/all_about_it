import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { CmsValidationException, CmsValidatorService, generateSkillNodeSlug } from './cms-validator.service.js';
import {
  extractWorkbookTabsFromXlsx,
  parseProgrammingLanguageWorkbook,
} from './programming-language.parser.js';

describe('Programming Language Workbook Parser', () => {
  it('skips Introduction/Path and KPI rows 1-6, maps Starter (6 cols) vs Better (5 cols), and allows empty URLs', () => {
    const kpiRows = [
      ['Thống kê tổng quan', '', '', '', '', ''],
      ['Tổng số bài', '30', '', '', '', ''],
      ['Đã có link', '4', '', '', '', ''],
      ['Chưa có link', '26', '', '', '', ''],
      ['Cập nhật', '2026', '', '', '', ''],
      ['', '', '', '', '', ''],
      ['', '', '', '', '', ''],
    ];

    const nodes = parseProgrammingLanguageWorkbook({
      pillar: 'Programming_Language',
      language: 'Python',
      fileName: 'AllAboutPython',
      tabs: [
        { name: 'Introduction', rows: [['Giới thiệu Python']] },
        { name: 'Path', rows: [['Lộ trình tổng quan']] },
        {
          name: 'Starter',
          rows: [
            ...kpiRows,
            ['STT', 'Tên', 'Mục tiêu', 'Chủ đề', 'URL', 'Comment'],
            [
              '1',
              'Biến và phép gán',
              'Hiểu cách khai báo biến động trong Python',
              'Biến & Kiểu dữ liệu',
              'https://github.com/example/python-vars',
              'Thử gán nhiều kiểu dữ liệu cho cùng 1 biến',
            ],
            [
              '2',
              'Chuỗi ký tự',
              'Thao tác cắt chuỗi và f-string',
              'Xử lý Chuỗi',
              '',
              'Luyện tập format chuỗi',
            ],
            ['', '', '', '', '', ''],
          ],
        },
        {
          name: 'Better',
          rows: [
            ...kpiRows.map((r) => r.slice(0, 5)),
            ['Tên', 'Mục tiêu', 'Chủ đề', 'URL', 'Comment'],
            [
              'List Comprehension',
              'Viết vòng lặp tạo list ngắn gọn',
              'Cấu trúc Dữ liệu',
              '',
              'So sánh với vòng lặp for truyền thống',
            ],
          ],
        },
        { name: 'Intermediate', rows: [['Tên', 'Mục tiêu', 'Chủ đề', 'URL', 'Comment']] },
        { name: 'Welldone', rows: [] },
        { name: 'Master', rows: [] },
      ],
    });

    expect(nodes).toHaveLength(3);
    expect(nodes[0]).toMatchObject({
      pillar: 'Programming_Language',
      category: 'Python',
      level: 'Starter',
      topic: 'Biến & Kiểu dữ liệu',
      orderIndex: 1,
      title: 'Biến và phép gán',
      summary: 'Hiểu cách khai báo biến động trong Python',
      practiceNote: 'Thử gán nhiều kiểu dữ liệu cho cùng 1 biến',
      referenceUrl: 'https://github.com/example/python-vars',
    });
    expect(nodes[1]).toMatchObject({
      level: 'Starter',
      orderIndex: 2,
      title: 'Chuỗi ký tự',
      referenceUrl: null,
    });
    expect(nodes[2]).toMatchObject({
      level: 'Better',
      orderIndex: 1,
      title: 'List Comprehension',
      topic: 'Cấu trúc Dữ liệu',
      referenceUrl: null,
    });
  });

  it('parses binary .xlsx workbooks identically to Google Sheets', () => {
    const wb = XLSX.utils.book_new();
    const introSheet = XLSX.utils.aoa_to_sheet([['Java Overview']]);
    const starterSheet = XLSX.utils.aoa_to_sheet([
      ['KPI', '10'],
      [''],
      ['STT', 'Tên', 'Mục tiêu', 'Chủ đề', 'URL', 'Comment'],
      ['1', 'JVM & JDK', 'Phân biệt JVM, JRE, JDK', 'Nền tảng Java', '', 'Cài đặt JDK 21'],
    ]);
    XLSX.utils.book_append_sheet(wb, introSheet, 'Introduction');
    XLSX.utils.book_append_sheet(wb, starterSheet, 'Starter');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const tabs = extractWorkbookTabsFromXlsx(buffer);
    const nodes = parseProgrammingLanguageWorkbook({
      pillar: 'Programming_Language',
      language: 'Java',
      fileName: 'AllAboutJava.xlsx',
      tabs,
    });

    expect(nodes).toHaveLength(1);
    expect(nodes[0]).toMatchObject({
      category: 'Java',
      level: 'Starter',
      topic: 'Nền tảng Java',
      title: 'JVM & JDK',
      orderIndex: 1,
      referenceUrl: null,
    });
  });

  it('validates non-empty URLs, allows empty URLs, and normalizes HTML/CSS slugs', () => {
    const validator = new CmsValidatorService();

    expect(
      generateSkillNodeSlug({
        pillar: 'Programming_Language',
        category: 'HTML/CSS',
        title: 'Flexbox cơ bản',
      }),
    ).toBe('programming-language-html-css-flexbox-co-ban');

    const valid = validator.validateDriveSkillNodes([
      {
        pillar: 'Programming_Language',
        category: 'Python',
        title: 'Biến',
        sourcePath: 'Programming_Language/Python/AllAboutPython/Starter/Biến/01-bien',
        contentMd: '## Mục tiêu bài học\nTest',
        byColor: null,
        sortOrder: 1,
        referenceUrl: null,
      },
    ]);
    expect(valid).toHaveLength(1);

    expect(() =>
      validator.validateDriveSkillNodes([
        {
          pillar: 'Programming_Language',
          category: 'Python',
          title: 'Bad URL',
          sourcePath: 'Programming_Language/Python/AllAboutPython/Starter/Biến/02-bad',
          contentMd: '## Mục tiêu bài học\nTest',
          byColor: null,
          sortOrder: 2,
          referenceUrl: 'not-a-valid-url',
        },
      ]),
    ).toThrow(CmsValidationException);
  });
});
