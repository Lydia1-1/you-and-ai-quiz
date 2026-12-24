# You & AI 计分模块

问卷的题库、计分、关系类型、追问和 AI 提示词都在这里。纯 ESM、零依赖、全部同步函数，不用 Node/DOM API，不发网络请求，浏览器和服务器都能直接 import `index.ts`。所有面向用户的文字都是英文。

| 文件 | 内容 |
|---|---|
| `types.ts` | 全部类型定义 |
| `data.ts` | **内容的唯一来源**：6 个维度、10 道生活情景固定题及每个选项的维度权重、4 组 8 个关系类型、洞察规则、14 个情景追问话题 |
| `engine.ts` | 计分、归一化、分类、洞察、追问选择 |
| `prompts.ts` | 三段提示词模板（`{{占位符}}`）、填充函数、容错 JSON 解析 |
| `index.ts` | 入口，顶部注释里有完整调用流程 |
| `../scoring.json` | `data.ts` 和提示词模板的只读快照，方便浏览，不要手改 |
| `tools/` | 校准和测试脚本（只在开发时用，网站不需要） |

## 接入流程

```ts
import * as Quiz from './model/index';

let answers: Quiz.Answer[] = [];
// 1. 固定题
for (const q of Quiz.getFixedQuestions()) {
  answers.push({ kind: 'fixed', questionId: q.id, optionIds: [/* 用户选的 */] });
}
// 2. 追问，默认 5 轮（DEFAULT_ROUNDS），答满 MIN_ROUNDS_FOR_RESULT(2) 轮后可提前看结果
for (let round = 1; round <= Quiz.DEFAULT_ROUNDS; round++) {
  const step = Quiz.prepareFollowup(answers, { round, totalRounds: Quiz.DEFAULT_ROUNDS });
  if (!step) break;
  let question = step.fallback;                       // AI 失败或超时就用它
  try {
    const parsed = Quiz.parseFollowupResponse(await callAI(step.prompt), step);
    question = parsed.question;
    answers = Quiz.applyTextScores(answers, parsed.scores); // 顺带给上一轮的语音回答打了分
  } catch {}
  // 展示 question.text、question.options（choice）或语音输入（open）。why 现在是空字符串，不显示
  answers.push({ kind: 'followup', question, optionIds: ['b'] });          // 点了选项
  // 或 answers.push({ kind: 'followup', question, text: transcript });     // 说了/打了字
}
// 3. 把还没打分的开放回答一次打完
const s = Quiz.buildScoringPrompt(answers);
if (s) answers = Quiz.applyTextScores(answers, Quiz.parseScoringResponse(await callAI(s.prompt), s.ids));
// 4. 结果
const result = Quiz.buildResult(answers);
// 5. 可选：引用用户原话的个性化解读
const personal = Quiz.parseInsightResponse(await callAI(Quiz.buildInsightPrompt(answers, result)));
```

- 每个提示词都是一个完整字符串，要求模型只输出 JSON；解析函数会去掉代码块标记、截取 JSON、校验字段、把分数夹到 -2…+2，解析失败时自动退回兜底题，不会抛错。
- choice 题用户改用语音回答时，只填 `text` 不填 `optionIds`，会走 AI 打分。
- 兜底题永远是 choice 格式，所以完全没有 AI 时整套问卷也能算出结果。
- 注意：网站（`site/`）从 2026-10-31 起不再使用兜底题，AI 失败时显示 “Fail to call API” 并让受访者重试；兜底题保留在模块里，需要时可以重新接上。
- `result.wellbeingFlag` 为 true 时，请在结果页温和地显示一行求助资源提示。

## 计分规则

1. 每个选项对 6 个维度给 -2…+2 的权重（`data.ts` 里逐题可查）。
2. 每个维度：`分数 = 100 × (实际得分 − 理论最低) / (理论最高 − 理论最低)`，理论最低/最高只算用户实际答过的题。单选题取各选项最低/最高值，多选题取负权重之和/正权重之和。没有任何证据的维度记 50。
3. AI 给语音回答打的分（-2…+2）乘以 AI 给出的置信度，同时把理论范围也按置信度放大，所以含糊的回答影响很小。
4. 分类：到每个类型画像的加权距离 `sqrt(Σ w·(分数 − 画像)² / Σ w)`，权重 = 类型对该维度的重视程度 × 该维度的证据量。第 2 题（AI 本质是什么）作为“认知定位”的类别线索：选项与类型的 `signature` 吻合时距离 × 0.85。最近的是主类型，第二近的显示为“你也有一点…的影子”。匹配度 = 100 − 1.5 × 距离。
5. 洞察：使用-依赖四象限必出一条；“情感依赖提醒”满足条件必出；其余矛盾点按优先级最多再取两条，总数不超过 4 条。

## 修改内容后

```bash
cd model
npm run test       # 类型检查 + 端到端流程测试 + 24 个典型作答的分类检查
npm run simulate   # 随机作答的类型分布 + 带噪声作答的混淆矩阵
npm run export     # 重新生成 ../scoring.json
```

改了题目权重后，类型画像（`TYPES[].profile`）可能需要重新校准：`tools/calibrate.mjs` 会打印每个类型的典型作答算出来的平均分，把画像调到这个附近即可。

## 已知局限

- 2026-10-31 第二版：按用户要求，所有题目改成生活情景题（“遇到这种情况你会怎么做/有什么感受”），由选项权重和 AI 打分推测维度，不再让用户直接自评。旧版（7 道直接问题 + 2 道可选题）备份在 `/mnt/project-files/backup-v1/`。
- “旁观者”和“指挥官”仍最容易混淆（带噪声测试里旁观者判对率约 61%），“照镜人”和“共创者”次之，主要靠第 2 题（AI 一夜之间变了你怎么想）区分。
- 按用户要求，界面不显示 why、说明小字和任何百分比；`buildResult` 仍返回分数和匹配度，供调试和个性化解读使用。
- 校准用的是我手写的典型作答和随机作答，等有真实用户数据后，建议按实际分布再调一次画像和洞察阈值。
- 提示词 2026-10-31 用 SiliconFlow 的 DeepSeek-V4.1-Flash 真实接口验证过（模拟受访者 70 多次完整流程，含中文回答、极短回答、提示词注入、情绪困扰）：追问和解读全部为英文、JSON 全部解析成功；“情绪困扰”标记 4 次中出 3 次，没有误报。解析函数对模型常见的 JSON 小错（少一个右括号、字段放错层级）做了容错，见 `tools/flow-test.mjs` 末尾的回归测试。

