import {Issue} from "../issue";
import {ABAPRule} from "./_abap_rule";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {Pragma} from "../abap/1_lexer/tokens";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {Comment, MacroCall, MacroContent, NativeSQL, Unknown} from "../abap/2_statements/statements/_statement";
import {ExpressionNode, StatementNode, TokenNode} from "../abap/nodes";
import {EditHelper, IEdit} from "../edit_helper";
import {Position} from "../position";
import {VirtualPosition} from "../virtual_position";

export class BlockIndentationConf extends BasicRuleConfig {
  /** Checks the full format of the code, the other layout rules have to be switched off, see the description of the rule */
  public fullFormat?: boolean = false;
}

const STEP = 2;

type Node = ExpressionNode | TokenNode;

/** an argument, or a word like EXPORTING, it starts a line */
interface IPart {
  first: AbstractToken;
  steps: number;
}

interface IBracket {
  open: AbstractToken;
  close: AbstractToken;
  content: readonly Node[];
}

enum Join {
  /** a comment in between is reported */
  Strict,
  /** a comment or pragma in between stays */
  KeepComment,
  /** only the line is checked, not the blanks */
  SameLine,
}

/** what is expected between a token and the token in front of it */
interface IExpected {
  /** the token starts a line, indented by the steps from the start of the line with the opening bracket, or by the blanks */
  line?: {open: number, steps: number} | {blanks: number};
  /** the token is on the same line as the previous token, with this number of blanks */
  join?: {blanks: number, type: Join};
}

/** the place of a statement in a chain like "DATA: a TYPE i, b TYPE i." */
interface IChained {
  /** the last token of the previous statement in the chain */
  previous: AbstractToken | undefined;
  /** the indentation, undefined if the chain is on one line */
  blanks: number | undefined;
}

interface IGap {
  text: string;
  problem: string | undefined;
  /** false if a comment or pragma is in the way */
  fixable: boolean;
}

/** finds the layout of the brackets, conditions and parameters of one statement, positions are indexes of the tokens */
class Layout {
  public readonly expected: IExpected[];
  /** the start of the innermost argument that the token is in, its other lines move together with it */
  public readonly partOf: (number | undefined)[];
  private readonly index = new Map<AbstractToken, number>();

  public constructor(statement: StatementNode, private readonly tokens: readonly AbstractToken[], private readonly full: boolean,
                     /** the first token of the statement itself, it is behind the colon or comma in a chain */
                     public readonly start: number) {
    this.expected = tokens.map(() => ({}));
    this.partOf = tokens.map(() => undefined);
    tokens.forEach((t, i) => {
      if (i >= start) {
        this.index.set(t, i);
      }
    });
    if (full) {
      this.addSections(statement);
    }
    this.visit(statement.getChildren());

    const last = tokens.length - 1;
    if (full && last > 0 && /^[.,]$/.test(tokens[last].getStr())) {
      this.expected[last].join = {blanks: 0, type: Join.KeepComment};
    }
  }

  private visit(nodes: readonly Node[]) {
    for (const node of nodes) {
      if (node instanceof TokenNode) {
        continue;
      }
      const bracket = this.findBracket(node);
      if (bracket && bracket.open.getRow() !== bracket.close.getRow()) {
        this.addBracket(bracket);
      } else if (this.isCondition(node)) {
        this.addCondition(node);
      } else if (this.full && node.get() instanceof Expressions.FunctionParameters) {
        this.addFunctionParameters(node);
      }
      this.visit(node.getChildren());
    }
  }

  private isCondition(node: Node): boolean {
    const type = node.get();
    return this.full
      && (type instanceof Expressions.Cond
      || type instanceof Expressions.ComponentCond
      || type instanceof Expressions.SQLCond);
  }

  private findBracket(node: ExpressionNode): IBracket | undefined {
    const children = node.getChildren();
    const condition = children.findIndex((c, i) => i > 0 && this.isCondition(c)
      && children[i - 1] instanceof TokenNode && children[i - 1].getFirstToken().getStr() === "(");
    let open = 0;
    if (condition > 0) {
      open = condition - 1;
    } else if (!(node.get() instanceof Expressions.MethodCallParam || node.get() instanceof Expressions.ValueBodyLine)) {
      // a constructor expression
      open = children.findIndex(c => c.get() instanceof Expressions.TypeNameOrInfer) + 1;
      if (open === 0) {
        return undefined;
      }
    }
    const close = children.findIndex((c, i) => i > open && c instanceof TokenNode && c.getFirstToken().getStr() === ")");
    if (close < 0 || children[open].getFirstToken().getStr() !== "(") {
      return undefined;
    }
    return {
      open: children[open].getFirstToken(),
      close: children[close].getFirstToken(),
      content: children.slice(open + 1, close),
    };
  }

  private addBracket(bracket: IBracket) {
    const open = this.index.get(bracket.open);
    const close = this.index.get(bracket.close);
    if (open === undefined || close === undefined) {
      return; // in front of the colon of a chained statement
    }

    this.addParts(this.findParts(bracket.content), open, close);
    this.expected[close].line = {open, steps: 0};
    const next = this.tokens[close + 1]?.getStr();
    if (next === "." || next === ",") {
      this.expected[close + 1].join = {blanks: 0, type: Join.SameLine};
    }
    this.addAssignments(bracket.content);
  }

  /** each part starts a line, "end" is the token behind the last part */
  private addParts(parts: readonly IPart[], open: number, end: number) {
    const starts: number[] = [];
    for (const part of parts) {
      const start = this.index.get(part.first)!;
      this.expected[start].line = {open, steps: part.steps};
      starts.push(start);
    }
    starts.forEach((start, i) => this.partOf.fill(start, start, starts[i + 1] ?? end));
  }

  /** a condition that is not alone in a bracket, each AND and OR starts a line if one of them is at a line break */
  private addCondition(node: ExpressionNode) {
    const first = this.index.get(node.getFirstToken());
    const last = this.index.get(node.getLastToken());
    if (first === undefined || last === undefined || this.expected[first].line) {
      return; // the last one is a condition in a bracket, it is done
    }
    const operators = this.findOperators(node);
    if (first === this.start || operators.some(o => this.isAtLineBreak(this.index.get(o.first)!)) === false) {
      return;
    }
    this.expected[first].join = {blanks: 1, type: Join.KeepComment};
    this.addParts(operators, first - 1, last + 1);
    this.joinOperands(operators);
  }

  private findOperators(condition: Node): IPart[] {
    // NOT in front of a bracket is a child too
    return (condition.getChildren() as readonly Node[])
      .filter(c => c instanceof TokenNode && /^(AND|OR|EQUIV)$/i.test(c.getFirstToken().getStr()))
      .map(c => ({first: c.getFirstToken(), steps: 1}));
  }

  private joinOperands(operators: readonly IPart[]) {
    for (const o of operators) {
      this.expected[this.index.get(o.first)! + 1].join = {blanks: 1, type: Join.KeepComment};
    }
  }

  private isAtLineBreak(index: number): boolean {
    const row = this.tokens[index].getRow();
    return this.tokens[index - 1].getEnd().getRow() !== row || this.tokens[index + 1].getRow() !== row;
  }

  /** the parameters of CALL FUNCTION, these are not in a bracket */
  private addFunctionParameters(node: ExpressionNode) {
    const first = this.index.get(node.getFirstToken());
    const last = this.index.get(node.getLastToken());
    if (first === undefined || last === undefined || first === this.start
        || this.tokens[first - 1].getRow() === this.tokens[last].getRow()) {
      return;
    }
    this.addParts(this.findParts([node]), this.start, last + 1);
    this.addAssignments([node]);
  }

  /** the parameters in the definition of a method or event */
  private addSections(statement: StatementNode) {
    let nodes: readonly Node[] = [];
    if (statement.get() instanceof Statements.Events) {
      nodes = statement.getChildren();
    } else if (statement.get() instanceof Statements.MethodDef) {
      nodes = statement.getChildren().flatMap(c => {
        const type = c.get();
        return type instanceof Expressions.MethodDefImporting
          || type instanceof Expressions.MethodDefExporting
          || type instanceof Expressions.MethodDefChanging
          || type instanceof Expressions.MethodDefReturning
          || type instanceof Expressions.MethodDefRaising
          || type instanceof Expressions.MethodDefExceptions
          || type instanceof Expressions.EventHandler ? c.getChildren() as readonly Node[] : [];
      });
    }

    const parts: IPart[] = [];
    nodes.forEach((node, i) => {
      const str = node.getFirstToken().getStr().toUpperCase();
      const type = node.get();
      if (node instanceof TokenNode && /^(IMPORTING|EXPORTING|CHANGING|RETURNING|RAISING|EXCEPTIONS)$/.test(str)) {
        parts.push({first: node.getFirstToken(), steps: 1});
      } else if (parts.length > 0 && nodes[i - 1].getLastToken().getStr() !== "("
          && (type instanceof Expressions.MethodParam
          || type instanceof Expressions.MethodParamOptional
          || type instanceof Expressions.MethodParamName
          || type instanceof Expressions.ClassName
          || type instanceof Expressions.NamespaceSimpleName
          || (node instanceof TokenNode && /^(!?VALUE|RESUMABLE|PREFERRED)$/.test(str)))) {
        parts.push({first: node.getFirstToken(), steps: 2});
      }
    });
    if (parts.length === 0) {
      return;
    }

    const first = this.index.get(parts[0].first);
    const last = this.index.get(nodes[nodes.length - 1].getLastToken());
    if (first === undefined || last === undefined || first === this.start) {
      return;
    }
    const end = statement.get() instanceof Statements.Events ? last : last + 1;
    if (this.tokens[first - 1].getRow() !== this.tokens[end - 1].getRow()) {
      this.addParts(parts, this.start, end);
    }
  }

  /** the arguments in the order of the source */
  private findParts(nodes: readonly Node[]): IPart[] {
    const parts: IPart[] = [];
    const add = (node: Node, steps = 1) => parts.push({first: node.getFirstToken(), steps});

    nodes.forEach((node, i) => {
      const type = node.get();
      if (this.isCondition(node)) {
        const operators = this.findOperators(node);
        add(node);
        parts.push(...operators);
        this.joinOperands(operators);
      } else if (type instanceof Expressions.MethodParameters || type instanceof Expressions.FunctionParameters) {
        for (const c of node.getChildren() as readonly Node[]) {
          if (c instanceof TokenNode) {
            add(c);
          } else if (c.get() instanceof Expressions.ParameterT) {
            add(c, 2);
          } else {
            c.getChildren().forEach(p => add(p as Node, 2));
          }
        }
      } else if (type instanceof Expressions.ParameterListS) {
        node.getChildren().forEach(p => add(p as Node));
      } else if (type instanceof Expressions.ValueBody
          || type instanceof Expressions.ConvBody
          || type instanceof Expressions.ReduceBody) {
        parts.push(...this.findParts(node.getChildren() as readonly Node[]));
      } else if (type instanceof Expressions.CondBody || type instanceof Expressions.SwitchBody) {
        (node.getChildren() as readonly Node[]).forEach((c, j, all) => {
          const isOperand = type instanceof Expressions.SwitchBody
            && c.get() instanceof Expressions.Source
            && (j === 0 || (j === 1 && all[0].get() instanceof Expressions.Let));
          const isBranch = c instanceof TokenNode && /^(WHEN|ELSE)$/i.test(c.getFirstToken().getStr());
          if (isOperand || isBranch || (j === 0 && c.get() instanceof Expressions.Let)) {
            add(c);
          }
        });
      } else if (type instanceof Expressions.For) {
        (node.getChildren() as readonly Node[]).forEach((c, j) => {
          if (j === 0
              || c.get() instanceof Expressions.Let
              || (c instanceof TokenNode && c.getFirstToken().getStr().toUpperCase() === "WHERE")) {
            add(c);
          }
        });
      } else if (i === 0
          || type instanceof Expressions.FieldAssignment
          || type instanceof Expressions.ValueBodyLine
          || type instanceof Expressions.ValueBase
          || type instanceof Expressions.ReduceNext
          || (type instanceof Expressions.Source && nodes[i - 1].get() instanceof Expressions.Let)
          || (node instanceof TokenNode && node.getFirstToken().getStr().toUpperCase() === "INIT")) {
        add(node);
      }
      // everything else continues the argument in front of it, like DEFAULT in VALUE or MAPPING in CORRESPONDING
    });

    return parts;
  }

  /** the assignments which are directly in the bracket, not the ones in brackets inside of it */
  private addAssignments(nodes: readonly Node[]) {
    for (const node of nodes) {
      const type = node.get();
      if (node instanceof TokenNode
          || type instanceof Expressions.Source
          || type instanceof Expressions.ValueBodyLine) {
        continue;
      }
      const children = node.getChildren() as readonly Node[];
      if (type instanceof Expressions.ParameterS
          || type instanceof Expressions.ParameterT
          || type instanceof Expressions.ParameterException
          || type instanceof Expressions.FunctionExportingParameter
          || type instanceof Expressions.FunctionParameterT
          || type instanceof Expressions.FieldAssignment
          || type instanceof Expressions.InlineFieldDefinition
          || type instanceof Expressions.ReduceNext) {
        children.forEach((c, i) => {
          if (c instanceof TokenNode && c.getFirstToken().getStr().endsWith("=")) {
            // "+=" and "-=" are two tokens
            const operator = children[i - 1] instanceof TokenNode ? children[i - 1] : c;
            this.addBlank(operator);
            this.addBlank(children[i + 1]);
          }
        });
      } else {
        this.addAssignments(children);
      }
    }
  }

  private addBlank(node: Node | undefined) {
    const found = node ? this.index.get(node.getFirstToken()) : undefined;
    if (found !== undefined) {
      this.expected[found].join = {blanks: 1, type: Join.Strict};
    }
  }
}

export class BlockIndentation extends ABAPRule {
  private conf = new BlockIndentationConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "block_indentation",
      title: "Block indentation",
      shortDescription: `Checks that arguments are indented by one step, with the closing bracket at the start of a line`,
      extendedInformation: `For method calls, VALUE, NEW and the other constructor expressions. A longer name of a method or
variable moves no other line.

It contradicts the rules align_parameters, line_only_punc and in_statement_indentation, use either this rule or these.
Clean ABAP recommends another layout, see
https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#close-brackets-at-line-end

A bracket that is closed on the line where it is opened is not checked. For all others:
- nothing follows the opening bracket on its line, and each argument starts on a line of its own
- the arguments are indented by two blanks from the start of the line with the opening bracket
- EXPORTING, IMPORTING, CHANGING, RECEIVING and EXCEPTIONS are alone on their lines, their parameters are indented by four blanks
- the closing bracket is the first character of its line, in the column where the line with the opening bracket starts,
and the end of the statement follows it on the same line
- there is one blank on both sides of the "=" of an argument

These are arguments too: LET, BASE, FOR, WHERE of FOR, each row of a table, the operand of SWITCH, WHEN, ELSE, INIT and NEXT.

An argument can have more lines, for example a long calculation. These lines are not checked, the quick fix moves them
together with the argument.

At most one issue is reported per statement, the quick fix changes the whole statement.

The option fullFormat checks the full format of the code. There is one format and no options for its details, so code looks the
same everywhere. Nothing is aligned with other lines. In addition to the above:
- there is one blank where the code has more than one, and none in front of the end of the statement
- the end of the statement is on the same line as the code in front of it, if no comment is between them
- if a condition has a line break at an AND, OR or EQUIV, then each of these starts a line, indented by two blanks from the start of
the line where the condition starts
- a bracket in a condition has the layout of the other brackets, also the one of xsdbool
- if a chain like "DATA: a TYPE i, b TYPE i." is not on one line, then nothing follows the colon on its line, and each part of the
chain starts a line, indented by two blanks, and by two more for each BEGIN OF around it
- if the parameters in a definition of a method or event are not on the line of its name, then IMPORTING, RETURNING, RAISING and so
on are alone on their lines, indented by two blanks, and the parameters and exceptions are indented by four blanks
- if the parameters of CALL FUNCTION are not on the line of its name, then they have the layout of the parameters in a bracket

Macros and native SQL are not checked.

Rules to switch off with fullFormat, as this rule decides the layout:
- these contradict it, their quick fixes and the one of this rule undo each other: align_parameters, align_pseudo_comments,
align_type_expressions, in_statement_indentation, line_only_punc
- these are not needed: colon_missing_space, double_space, keep_single_parameter_on_one_line, line_break_multiple_parameters,
max_one_method_parameter_per_line, space_before_colon, space_before_dot

Not part of the full format yet, so keep the rules for these: contains_tab, empty_line_in_statement, final_newline, indentation,
keyword_case, max_one_statement, newline_between_methods, sequential_blank, whitespace_end`,
      tags: [RuleTag.SingleFile, RuleTag.Whitespace, RuleTag.Quickfix],
      badExample: `me->read( EXPORTING i_name  = l_name
          IMPORTING e_text  = DATA(l_text)
                    e_error = DATA(l_error) ).`,
      goodExample: `me->read(
  EXPORTING
    i_name = l_name
  IMPORTING
    e_text = DATA(l_text)
    e_error = DATA(l_error)
).

DATA(l_items) = VALUE t_items(
  ( id = 1 price = 2 )
  (
    id = 2
    price = 3
  )
).

l_text = me->reader(
  i_name = l_name
)->text(
  i_from = 1
  i_to = 2
).`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: BlockIndentationConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];

    let rows: string[] | undefined = undefined;
    const chains = this.conf.fullFormat === true ? this.findChains(file) : undefined;
    for (const statement of file.getStatements()) {
      if (this.conf.fullFormat !== true && statement.getFirstToken().getRow() === statement.getLastToken().getRow()) {
        continue;
      }
      const type = statement.get();
      if (type instanceof Unknown
          || type instanceof NativeSQL
          || type instanceof MacroCall
          || type instanceof MacroContent) {
        continue; // blanks can have a meaning
      }
      rows = rows ?? file.getRawRows();
      const issue = this.checkStatement(file, rows, statement, chains?.get(statement));
      if (issue) {
        issues.push(issue);
      }
    }

    return issues;
  }

  private findChains(file: ABAPFile): Map<StatementNode, IChained> {
    const chains = new Map<string, StatementNode[]>();
    for (const statement of file.getStatements()) {
      const colon = statement.getColon()?.getStart();
      if (colon === undefined || colon instanceof VirtualPosition || statement.get() instanceof Comment) {
        continue;
      }
      const key = colon.getRow() + "," + colon.getCol();
      const chain = chains.get(key);
      if (chain) {
        chain.push(statement);
      } else {
        chains.set(key, [statement]);
      }
    }

    const ret = new Map<StatementNode, IChained>();
    for (const chain of chains.values()) {
      const row = chain[0].getFirstToken().getRow();
      const oneLine = row === chain[chain.length - 1].getLastToken().getRow();
      const indent = this.indentation(file.getRawRows()[row - 1]);
      let steps = 1;
      let previous: AbstractToken | undefined = undefined;
      for (const statement of chain) {
        if (this.isEndOfStructure(statement)) {
          steps = Math.max(1, steps - 1);
        }
        ret.set(statement, {previous, blanks: oneLine ? undefined : indent + steps * STEP});
        if (this.isBeginOfStructure(statement)) {
          steps++;
        }
        previous = statement.getLastToken();
      }
    }
    return ret;
  }

  private isBeginOfStructure(statement: StatementNode): boolean {
    const type = statement.get();
    return type instanceof Statements.DataBegin
      || type instanceof Statements.ClassDataBegin
      || type instanceof Statements.StaticBegin
      || type instanceof Statements.ConstantBegin
      || type instanceof Statements.TypeBegin
      || type instanceof Statements.TypeEnumBegin
      || type instanceof Statements.TypeMeshBegin;
  }

  private isEndOfStructure(statement: StatementNode): boolean {
    const type = statement.get();
    return type instanceof Statements.DataEnd
      || type instanceof Statements.ClassDataEnd
      || type instanceof Statements.StaticEnd
      || type instanceof Statements.ConstantEnd
      || type instanceof Statements.TypeEnd
      || type instanceof Statements.TypeEnumEnd
      || type instanceof Statements.TypeMeshEnd;
  }

  private checkStatement(file: ABAPFile, rows: readonly string[], statement: StatementNode, chained?: IChained): Issue | undefined {
    const colon = statement.getColon();
    const all = statement.getTokens().filter(t => !(t instanceof Pragma));
    // the tokens in front of the colon belong to all statements of the chain
    let tokens = colon === undefined ? all : all.filter(t => t.getStart().isAfter(colon.getStart()));
    let start = 0;
    if (colon && chained && tokens.length > 1) {
      const front = chained.previous ? [chained.previous] : [...all.slice(0, all.length - tokens.length), colon];
      start = front.length;
      tokens = [...front, ...tokens];
    }
    if (tokens.length < 2 || tokens.some(t => t.getStart() instanceof VirtualPosition)) {
      return undefined;
    }

    const full = this.conf.fullFormat === true;
    const layout = new Layout(statement, tokens, full, start);
    if (full === false && layout.expected.every(e => e.line === undefined)) {
      return undefined;
    }
    if (chained && start > 0) {
      if (chained.blanks === undefined) {
        layout.expected[start].join = {blanks: 1, type: Join.KeepComment};
      } else {
        layout.expected[start].line = {blanks: chained.blanks};
      }
      if (start > 1 && /\w$/.test(tokens[start - 2].getStr())) {
        layout.expected[start - 1].join = {blanks: 0, type: Join.KeepComment};
      }
    }

    const newline = rows[0].endsWith("\r") ? "\r\n" : "\n";
    /** the indentation of the line that the token is on, after the fix */
    const indents: number[] = [this.indentation(rows[tokens[0].getRow() - 1])];
    /** the number of columns that the token moves */
    const moved: number[] = [0];
    let column = tokens[0].getCol() - 1;

    let problem: {token: AbstractToken, message: string} | undefined = undefined;
    let fixable = true;
    let firstChange = 0;
    let lastChange = 0;
    const texts: string[] = [""];

    for (let i = 1; i < tokens.length; i++) {
      const before = this.rawText(rows, tokens[i - 1].getEnd(), tokens[i].getStart());
      const expected = layout.expected[i];

      let gap: IGap;
      if (expected.line) {
        const {line} = expected;
        const indent = "blanks" in line ? line.blanks : indents[line.open] + line.steps * STEP;
        gap = this.startLine(before, indent, newline, tokens[i]);
      } else if (expected.join) {
        gap = this.joinLine(before, expected.join, tokens[i]);
      } else if (before.includes("\n")) {
        gap = this.moveLine(before, moved[layout.partOf[i] ?? layout.start] ?? 0, newline, tokens[i]);
      } else if (full === false) {
        gap = {text: before, problem: undefined, fixable: true};
      } else {
        // blanks are optional in some places, so none are added
        gap = this.joinLine(before, {blanks: before === "" ? 0 : 1, type: Join.KeepComment}, tokens[i]);
      }

      if (gap.problem && problem === undefined) {
        problem = {token: tokens[i], message: gap.problem};
      }
      fixable = fixable && gap.fixable;
      if (gap.text !== before) {
        firstChange = firstChange || i;
        lastChange = i;
      }
      texts.push(gap.text);

      const lastLine = gap.text.substring(gap.text.lastIndexOf("\n") + 1);
      if (gap.text.includes("\n")) {
        column = lastLine.length;
        indents.push(this.indentation(lastLine));
      } else {
        column += tokens[i - 1].getStr().length + lastLine.length;
        indents.push(indents[i - 1]);
      }
      let columns = column - (tokens[i].getCol() - 1);
      if (columns !== 0 && (layout.partOf[i] === i || (i === start && start > 0))) {
        // an argument from the middle of a line, its other lines must not end up to the left of it
        columns = Math.max(columns, column + STEP - this.leftmostLine(tokens, layout, i, layout.partOf[i]));
      }
      moved.push(columns);
    }

    if (problem === undefined) {
      return undefined;
    }

    let fix: IEdit | undefined = undefined;
    if (fixable) {
      let text = texts[firstChange];
      for (let i = firstChange + 1; i <= lastChange; i++) {
        text += tokens[i - 1].getStr() + texts[i];
      }
      fix = EditHelper.replaceRange(file, tokens[firstChange - 1].getEnd(), tokens[lastChange].getStart(), text);
    }
    const {token, message} = problem as {token: AbstractToken, message: string};
    return Issue.atToken(file, token, message, this.getMetadata().key, this.conf.severity, fix);
  }

  /** the smallest indentation of the other lines of an argument, without the ones that have a place of their own */
  private leftmostLine(tokens: readonly AbstractToken[], layout: Layout, first: number, part: number | undefined): number {
    let ret = Infinity;
    for (let i = first + 1; i < tokens.length; i++) {
      if (layout.partOf[i] === part
          && layout.expected[i].line === undefined
          && layout.expected[i].join === undefined
          && tokens[i].getRow() !== tokens[i - 1].getEnd().getRow()) {
        ret = Math.min(ret, tokens[i].getCol() - 1);
      }
    }
    return ret;
  }

  private startLine(before: string, indent: number, newline: string, token: AbstractToken): IGap {
    const lines = before.split(/\r?\n/);
    const last = lines.pop()!;
    if (lines.length === 0) {
      // a pragma can be between the tokens, it stays where it is
      return {
        text: before.trimEnd() + newline + " ".repeat(indent),
        problem: `Start a new line at "${token.getStr()}"`,
        fixable: true,
      };
    } else if (this.indentation(last) === indent) {
      return {text: before, problem: undefined, fixable: true};
    }
    return {
      text: this.indentLines(lines, last, indent, newline),
      problem: `Indent "${token.getStr()}" to column ${indent + 1}`,
      fixable: true,
    };
  }

  private joinLine(before: string, join: {blanks: number, type: Join}, token: AbstractToken): IGap {
    const sameLine = before.includes("\n") === false;
    const onlyBlanks = before.trim() === "";
    if (before === " ".repeat(join.blanks)
        || (onlyBlanks === false && (sameLine || join.type === Join.KeepComment))
        || (sameLine && join.type === Join.SameLine)) {
      return {text: before, problem: undefined, fixable: true};
    }
    let problem = `Use ${join.blanks === 1 ? "one blank" : "no blanks"} in front of "${token.getStr()}"`;
    if (join.type === Join.SameLine) {
      problem = `Move "${token.getStr()}" behind the closing bracket`;
    }
    return {
      text: onlyBlanks ? " ".repeat(join.blanks) : before,
      problem,
      fixable: onlyBlanks,
    };
  }

  /** a line inside of an argument, it keeps its distance to the start of the argument */
  private moveLine(before: string, columns: number, newline: string, token: AbstractToken): IGap {
    if (columns === 0) {
      return {text: before, problem: undefined, fixable: true};
    }
    const lines = before.split(/\r?\n/);
    const last = lines.pop()!;
    // a multiplication in the first column is a comment
    const indent = Math.max(token.getStr().startsWith("*") ? 1 : 0, this.indentation(last) + columns);
    return {text: this.indentLines(lines, last, indent, newline), problem: undefined, fixable: true};
  }

  /** the lines between two tokens are empty, comments or pragmas */
  private indentLines(lines: readonly string[], last: string, indent: number, newline: string): string {
    const blanks = " ".repeat(indent);
    const moved = lines.map((line, i) => {
      if (i === 0 || line.trim() === "" || line.startsWith("*")) {
        return line;
      }
      return blanks + line.trimStart();
    });
    return [...moved, blanks + last.trimStart()].join(newline);
  }

  private indentation(line: string): number {
    return line.length - line.trimStart().length;
  }

  private rawText(rows: readonly string[], start: Position, end: Position): string {
    if (start.getRow() === end.getRow()) {
      return rows[start.getRow() - 1].substring(start.getCol() - 1, end.getCol() - 1);
    }
    return [
      rows[start.getRow() - 1].substring(start.getCol() - 1),
      ...rows.slice(start.getRow(), end.getRow() - 1),
      rows[end.getRow() - 1].substring(0, end.getCol() - 1),
    ].join("\n");
  }

}
