const { getDb } = require('../database/connection');

// 生成会议投稿 LaTeX 模板
function generateMeetingLatexTemplate(meeting) {
  return `\\documentclass[conference]{IEEEtran}
\\IEEEoverridecommandlockouts
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{algorithmic}
\\usepackage{graphicx}
\\usepackage{textcomp}
\\usepackage{xcolor}
\\usepackage{hyperref}

\\def\\BibTeX{{\\rm B\\kern-.05em{\\sc i\\kern-.025em b}\\kern-.08em
    T\\kern-.1667em\\lower.7ex\\hbox{E}\\kern-.125emX}}

\\title{Title of Your Paper}

\\author{
\\IEEEauthorblockN{Author 1$^{1}$, Author 2$^{2}$, Author 3$^{1}$}
\\IEEEauthorblockA{$^{1}$Department of Computer Science\\&Technology\\\\
University Name\\\\
City, Country\\\\
Email: author1@example.com}
\\IEEEauthorblockA{$^{2}$School of Engineering\\\\
University Name\\\\
City, Country\\\\
Email: author2@example.com}
}

\\begin{document}

\\maketitle

\\begin{abstract}
This document provides a template for submitting papers to ${meeting.title || 'the conference'}. 
Please follow the formatting guidelines specified in the submission instructions.

\\textit{Index Terms}---Keyword1, Keyword2, Keyword3, Keyword4
\\end{abstract}

\\section{INTRODUCTION}
Start your introduction here. This section should provide context for your work, 
summarize the contributions, and outline the structure of the paper.

\\section{RELATED WORK}
Discuss related research and how your work builds upon or differs from existing approaches.

\\section{PROPOSED METHOD}
Describe your proposed method in detail. Include algorithms, diagrams, and technical details.

\\section{EXPERIMENTS}
Present your experimental setup, datasets used, and results. Include tables and figures as needed.

\\begin{table}[htbp]
  \\caption{Experimental Results}
  \\begin{center}
  \\begin{tabular}{|c|c|c|c|}
    \\hline
    Method & Accuracy & Precision & Recall \\\\
    \\hline
    Baseline & 85.2 & 82.1 & 88.3 \\\\
    \\hline
    Proposed & 92.5 & 91.2 & 93.8 \\\\
    \\hline
  \\end{tabular}
  \\label{tab1}
  \\end{center}
\\end{table}

\\section{CONCLUSION}
Summarize your findings and discuss future work directions.

\\section*{ACKNOWLEDGMENT}
Acknowledgment of any support or funding received.

\\begin{thebibliography}{10}
\\bibitem{IEEEhowto:kopka}
H.~Kopka and P.~W. Daly, \\emph{A Guide to LaTeX}, 3rd~ed.\hskip 1em plus 0.5em minus 0.4em
Springer-Verlag, New York, 1999.

\\bibitem{IEEEhowto:latex}
Lamport, L., \\emph{LaTeX: A Document Preparation System}. Addison-Wesley, 1986.
\\end{thebibliography}

\\end{document}
`;
}

// 生成期刊投稿 LaTeX 模板
function generateJournalLatexTemplate(journal) {
  return `\\documentclass[journal,12pt,onecolumn]{IEEEtran}
\\IEEEoverridecommandlockouts
\\usepackage{cite}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{algorithmic}
\\usepackage{graphicx}
\\usepackage{textcomp}
\\usepackage{xcolor}
\\usepackage{hyperref}

\\def\\BibTeX{{\\rm B\\kern-.05em{\\sc i\\kern-.025em b}\\kern-.08em
    T\\kern-.1667em\\lower.7ex\\hbox{E}\\kern-.125emX}}

\\title{Title of Your Manuscript for ${journal.title || journal.shortTitle || 'Publication'}}

\\author{
\\IEEEauthorblockN{Author Full Name$^{1,2}$, Coauthor Name$^{1}$, and Third Author$^{2}$}
\\IEEEauthorblockA{$^{1}$Department of Computer Science\\\\
${journal.publisher || 'Publisher Name'}\\\\
City, Country\\\\
Email: author@example.com}
\\IEEEauthorblockA{$^{2}$School of Engineering\\\\
University Name\\\\
City, Country\\\\
Email: coauthor@example.com}
}

\\begin{document}

\\maketitle

\\begin{abstract}
This document provides a template for submitting manuscripts to ${journal.title || journal.shortTitle || 'the journal'}. 
The abstract should briefly summarize the contents of the paper in 150--250 words.

\\textit{Index Terms}---Keyword1; Keyword2; Keyword3; Keyword4
\\end{abstract}

\\begin{IEEEkeywords}
Keyword1, Keyword2, Keyword3, Keyword4
\\end{IEEEkeywords}

\\section{INTRODUCTION}
The introduction should establish the context and motivation for your work. 
Clearly state the problem being addressed and summarize your main contributions.

\\section{BACKGROUND AND RELATED WORK}
Provide sufficient background information to understand your work. 
Discuss relevant literature and position your work within the existing body of knowledge.

\\section{THEORETICAL FOUNDATIONS}
Present any necessary theoretical background or mathematical formulations 
required to understand your methodology.

\\section{PROPOSED APPROACH}
Describe your proposed approach in detail. This is the main body of your paper. 
Include algorithms, flowcharts, and technical descriptions.

\\section{EXPERIMENTAL EVALUATION}
Describe your experimental setup, datasets, evaluation metrics, and results. 
Include tables and figures to present your findings clearly.

\\begin{figure}[!t]
  \\centering
  \\includegraphics[width=\\linewidth]{figure.png}
  \\caption{Example figure caption.}
  \\label{fig_example}
\\end{figure}

\\begin{table}[!t]
  \\renewcommand{\\arraystretch}{1.3}
  \\caption{Comparison of Results}
  \\label{tab_results}
  \\centering
  \\begin{tabular}{|c|c|c|c|c|}
    \\hline
    Method & Metric 1 & Metric 2 & Metric 3 & Metric 4 \\\\
    \\hline
    Baseline & 78.5 & 82.3 & 79.1 & 81.0 \\\\
    \\hline
    Proposed & 91.2 & 93.8 & 90.5 & 92.1 \\\\
    \\hline
    SOTA & 88.7 & 90.2 & 87.9 & 89.5 \\\\
    \\hline
  \\end{tabular}
\\end{table}

\\section{DISCUSSION}
Interpret your results and discuss their implications. 
Address limitations of your work and suggest directions for future research.

\\section{CONCLUSION}
Summarize your main contributions and findings. 
Highlight the significance of your work and its impact on the field.

\\section*{ACKNOWLEDGMENT}
This work was supported by [Grant Agency Name] under Grant No. [Grant Number].

\\bibliographystyle{IEEEtran}
\\bibliography{references}

\\end{document}
`;
}

// 生成会议投稿 Word 模板内容（HTML格式，可另存为Word）
function generateMeetingWordTemplate(meeting) {
  return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'>
<head>
<meta charset="UTF-8">
<title>${meeting.title} - Submission Template</title>
<style>
body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.5; }
.title { font-size: 18pt; font-weight: bold; text-align: center; margin-bottom: 20px; }
.author { font-size: 12pt; text-align: center; margin-bottom: 10px; }
.affiliation { font-size: 11pt; text-align: center; color: #666; margin-bottom: 20px; }
.section { font-size: 14pt; font-weight: bold; margin-top: 15px; margin-bottom: 10px; }
.subsection { font-size: 12pt; font-weight: bold; margin-top: 12px; margin-bottom: 8px; }
.abstract { font-style: italic; margin-bottom: 20px; }
.keywords { margin-bottom: 20px; }
.table { border-collapse: collapse; width: 100%; margin: 15px 0; }
.table th, .table td { border: 1px solid #000; padding: 8px; text-align: center; }
.table th { background-color: #f0f0f0; }
.figure { text-align: center; margin: 15px 0; }
.caption { font-size: 11pt; font-style: italic; }
</style>
</head>
<body>

<div class="title">Title of Your Paper</div>

<div class="author">Author 1, Author 2, Author 3</div>
<div class="affiliation">
  $^{1}$Department of Computer Science, University Name, City, Country<br>
  $^{2}$School of Engineering, University Name, City, Country<br>
  Email: author1@university.edu, author2@university.edu
</div>

<div class="section">ABSTRACT</div>
<div class="abstract">
  This document provides a template for submitting papers to ${meeting.title || 'the conference'}. 
  Please follow the formatting guidelines specified in the submission instructions.
</div>

<div class="keywords"><strong>Index Terms:</strong> Keyword1, Keyword2, Keyword3, Keyword4</div>

<div class="section">1. INTRODUCTION</div>
<p>Start your introduction here. This section should provide context for your work, summarize the contributions, and outline the structure of the paper.</p>

<div class="section">2. RELATED WORK</div>
<p>Discuss related research and how your work builds upon or differs from existing approaches.</p>

<div class="section">3. PROPOSED METHOD</div>
<p>Describe your proposed method in detail. Include algorithms, diagrams, and technical details.</p>

<div class="subsection">3.1 Subsection Title</div>
<p>Provide details about specific aspects of your method.</p>

<div class="section">4. EXPERIMENTS</div>
<p>Present your experimental setup, datasets used, and results. Include tables and figures as needed.</p>

<table class="table">
  <tr><th>Method</th><th>Accuracy</th><th>Precision</th><th>Recall</th></tr>
  <tr><td>Baseline</td><td>85.2%</td><td>82.1%</td><td>88.3%</td></tr>
  <tr><td>Proposed</td><td>92.5%</td><td>91.2%</td><td>93.8%</td></tr>
</table>

<div class="figure">
  <img src="figure.png" alt="Example Figure" style="max-width: 100%;">
  <div class="caption">Figure 1: Example figure caption.</div>
</div>

<div class="section">5. CONCLUSION</div>
<p>Summarize your findings and discuss future work directions.</p>

<div class="section">ACKNOWLEDGMENT</div>
<p>Acknowledgment of any support or funding received.</p>

<div class="section">REFERENCES</div>
<p>[1] Author, A., & Author, B. (Year). Title of article. <em>Journal Name</em>, <em>Volume</em>(Issue), Page range.</p>
<p>[2] Author, C. (Year). Title of book. Publisher.</p>

</body>
</html>`;
}

// 生成期刊投稿 Word 模板内容
function generateJournalWordTemplate(journal) {
  return `<!DOCTYPE html>
<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word'>
<head>
<meta charset="UTF-8">
<title>${journal.title || journal.shortTitle} - Manuscript Template</title>
<style>
body { font-family: 'Times New Roman', serif; font-size: 12pt; line-height: 1.6; }
.title { font-size: 20pt; font-weight: bold; text-align: center; margin-bottom: 24px; }
.author { font-size: 12pt; text-align: center; margin-bottom: 8px; }
.affiliation { font-size: 11pt; text-align: center; color: #555; margin-bottom: 24px; }
.section { font-size: 14pt; font-weight: bold; margin-top: 20px; margin-bottom: 12px; }
.subsection { font-size: 12pt; font-weight: bold; margin-top: 15px; margin-bottom: 10px; }
.abstract { font-style: italic; margin: 15px 0; padding: 10px; background-color: #f9f9f9; }
.keywords { margin-bottom: 20px; }
.table { border-collapse: collapse; width: 100%; margin: 20px 0; }
.table th, .table td { border: 1px solid #333; padding: 10px; text-align: center; }
.table th { background-color: #e8e8e8; }
.figure { text-align: center; margin: 20px 0; }
.caption { font-size: 11pt; font-style: italic; }
.references { margin-top: 20px; }
</style>
</head>
<body>

<div class="title">Title of Your Manuscript for ${journal.title || journal.shortTitle || 'Publication'}</div>

<div class="author">Author Full Name$^{1,2}$, Coauthor Name$^{1}$, Third Author$^{2}$</div>
<div class="affiliation">
  $^{1}$Department of Computer Science, ${journal.publisher || 'University Name'}, City, Country<br>
  $^{2}$School of Engineering, University Name, City, Country<br>
  Emails: author@university.edu, coauthor@university.edu
</div>

<div class="section">ABSTRACT</div>
<div class="abstract">
  This document provides a template for submitting manuscripts to ${journal.title || journal.shortTitle || 'the journal'}. 
  The abstract should briefly summarize the contents of the paper in 150--250 words, including the problem addressed, 
  the methodology used, key results, and conclusions.
</div>

<div class="keywords"><strong>Index Terms:</strong> Keyword1; Keyword2; Keyword3; Keyword4</div>

<div class="section">1. INTRODUCTION</div>
<p>The introduction should establish the context and motivation for your work. Clearly state the problem being addressed, 
review the relevant literature briefly, and summarize your main contributions. The introduction should end with an 
outline of the paper structure.</p>

<div class="section">2. BACKGROUND AND RELATED WORK</div>
<p>Provide sufficient background information to understand your work. Discuss relevant literature and position your 
work within the existing body of knowledge. Highlight gaps in current research that your work addresses.</p>

<div class="section">3. THEORETICAL FOUNDATIONS</div>
<p>Present any necessary theoretical background or mathematical formulations required to understand your methodology. 
This section should provide the theoretical underpinnings for your approach.</p>

<div class="section">4. PROPOSED APPROACH</div>
<p>Describe your proposed approach in detail. This is the main body of your paper. Include algorithms, 
flowcharts, and technical descriptions. Explain the novelty and advantages of your approach compared to existing methods.</p>

<div class="subsection">4.1 Key Component</div>
<p>Describe a key component of your approach in detail.</p>

<div class="subsection">4.2 Algorithm Description</div>
<p>Present your algorithm with clear pseudocode or mathematical formulations.</p>

<div class="section">5. EXPERIMENTAL EVALUATION</div>
<p>Describe your experimental setup, datasets, evaluation metrics, and results. Include tables and figures 
to present your findings clearly. Compare your results with state-of-the-art methods.</p>

<table class="table">
  <tr><th>Method</th><th>Metric 1</th><th>Metric 2</th><th>Metric 3</th><th>Metric 4</th></tr>
  <tr><td>Baseline</td><td>78.5%</td><td>82.3%</td><td>79.1%</td><td>81.0%</td></tr>
  <tr><td>Proposed</td><td>91.2%</td><td>93.8%</td><td>90.5%</td><td>92.1%</td></tr>
  <tr><td>SOTA</td><td>88.7%</td><td>90.2%</td><td>87.9%</td><td>89.5%</td></tr>
</table>

<div class="figure">
  <img src="figure.png" alt="Experimental Results" style="max-width: 100%;">
  <div class="caption">Figure 1: Comparison of experimental results across different methods.</div>
</div>

<div class="section">6. DISCUSSION</div>
<p>Interpret your results and discuss their implications. Address limitations of your work and suggest 
directions for future research. Discuss how your findings contribute to the field.</p>

<div class="section">7. CONCLUSION</div>
<p>Summarize your main contributions and findings. Highlight the significance of your work and its 
impact on the field. Conclude with a brief discussion of future research directions.</p>

<div class="section">ACKNOWLEDGMENT</div>
<p>This work was supported by [Grant Agency Name] under Grant No. [Grant Number]. We thank the anonymous 
reviewers for their valuable comments and suggestions.</p>

<div class="section">REFERENCES</div>
<div class="references">
<p>[1] Author, A. B., & Author, C. D. (Year). Title of article. <em>Journal Name</em>, <em>Volume</em>(Issue), Page range. https://doi.org/xx.xxxx/yyyy</p>
<p>[2] Author, E. F. (Year). Title of book. Publisher Name.</p>
<p>[3] Author, G. H., Author, I. J., & Author, K. L. (Year). Title of conference paper. In <em>Proceedings of the Xth Conference on Topic</em> (pp. Page range). Publisher.</p>
</div>

</body>
</html>`;
}

// GET /templates/latex/:type/:id - 获取 LaTeX 模板
async function getLatexTemplate(ctx, next) {
  const { type, id } = ctx.params;
  
  const db = await getDb();
  let item = null;
  
  if (type === 'meeting') {
    const r = db.exec("SELECT title FROM meetings WHERE id = ?", [id]);
    if (r.length > 0 && r[0].values.length > 0) {
      item = { title: r[0].values[0][0] };
    }
  } else if (type === 'journal') {
    const r = db.exec("SELECT title, short_title, publisher FROM journals WHERE id = ?", [id]);
    if (r.length > 0 && r[0].values.length > 0) {
      item = { 
        title: r[0].values[0][0], 
        shortTitle: r[0].values[0][1],
        publisher: r[0].values[0][2]
      };
    }
  }
  
  if (!item) {
    ctx.errMsg = '未找到相关会议或期刊';
    return next();
  }
  
  let template;
  if (type === 'meeting') {
    template = generateMeetingLatexTemplate(item);
  } else {
    template = generateJournalLatexTemplate(item);
  }
  
  ctx.set('Content-Type', 'text/plain; charset=utf-8');
  ctx.set('Content-Disposition', `attachment; filename="${item.title || 'template'}.tex"`);
  ctx.body = template;
}

// GET /templates/word/:type/:id - 获取 Word 模板
async function getWordTemplate(ctx, next) {
  const { type, id } = ctx.params;
  
  const db = await getDb();
  let item = null;
  
  if (type === 'meeting') {
    const r = db.exec("SELECT title FROM meetings WHERE id = ?", [id]);
    if (r.length > 0 && r[0].values.length > 0) {
      item = { title: r[0].values[0][0] };
    }
  } else if (type === 'journal') {
    const r = db.exec("SELECT title, short_title, publisher FROM journals WHERE id = ?", [id]);
    if (r.length > 0 && r[0].values.length > 0) {
      item = { 
        title: r[0].values[0][0], 
        shortTitle: r[0].values[0][1],
        publisher: r[0].values[0][2]
      };
    }
  }
  
  if (!item) {
    ctx.errMsg = '未找到相关会议或期刊';
    return next();
  }
  
  let template;
  if (type === 'meeting') {
    template = generateMeetingWordTemplate(item);
  } else {
    template = generateJournalWordTemplate(item);
  }
  
  ctx.set('Content-Type', 'text/html; charset=utf-8');
  ctx.set('Content-Disposition', `attachment; filename="${item.title || 'template'}.html"`);
  ctx.body = template;
}

module.exports = { getLatexTemplate, getWordTemplate };
