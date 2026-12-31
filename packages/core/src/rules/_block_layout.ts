import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {WParenLeftW} from "../abap/1_lexer/tokens";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode, StatementNode, TokenNode, TokenNodeRegex} from "../abap/nodes";

/** the layout that the rule block_indentation expects */

export const STEP = 2;

/** a list that is longer than this has a line for each of its parts, a shorter one is on one line */
export const MAX_LIST = 60;

/** a statement that is longer than this is broken at fixed places, including its indentation */
export const MAX_LINE = 100;

/** ABAP does not allow longer lines */
export const MAX_ABAP_LINE = 255;

type Node = ExpressionNode | TokenNode;

/** an argument, or a word like EXPORTING, it starts a line */
interface IPart {
  first: AbstractToken;
  /** of an operator with more than one token, like BIT-AND */
  last?: AbstractToken;
  steps: number;
}

interface IBracket {
  open: AbstractToken;
  close: AbstractToken;
  content: readonly Node[];
  /** the bracket only groups the operands of a calculation */
  isCalculation: boolean;
  /** of a call, constructor expression and so on, not of a condition, calculation or subquery */
  isList: boolean;
}

/** a part of the statement that can have line breaks, always the same ones */
interface IGroup {
  /** the first and last token */
  first: number;
  last: number;
  parts: readonly IPart[];
  /** the steps of the parts are counted from the line with this token */
  open: number;
  /** the closing bracket, it starts a line too */
  close?: number;
  /** it is too long for one line */
  isSplit: boolean;
  /** it has line breaks if there is one inside of it */
  isOuter: boolean;
  /** a line break in a string template is the last thing to do */
  isInTemplate: boolean;
}

export enum Join {
  /** a comment in between is reported */
  Strict,
  /** a comment or pragma in between stays */
  KeepComment,
  /** only the line is checked, not the blanks */
  SameLine,
}

/** what is expected between a token and the token in front of it */
export interface IExpected {
  /** the token starts a line, indented by the steps from the start of the line with the opening bracket, or by the blanks */
  line?: {open: number, steps: number} | {blanks: number};
  /** the token is on the same line as the previous token, with this number of blanks */
  join?: {blanks: number, type: Join};
}

/** "name = value", positions are indexes of the tokens */
export interface IPair {
  name: number;
  operator: number;
  /** the last token of the value */
  end: number;
}

/** a declaration, parameter or argument with a column in it, positions are indexes of the tokens */
export interface IColumn {
  first: number;
  last: number;
  /** the blanks that the column adds to the line, as long as it is on one line */
  blanks: number;
}

/** finds the layout of the brackets, conditions and parameters of one statement, positions are indexes of the tokens */
export class Layout {
  public readonly expected: IExpected[];
  /** the start of the innermost argument that the token is in, its other lines move together with it */
  public readonly partOf: (number | undefined)[];
  /** the ones in lists, for these the "=" is in a column */
  public readonly pairs: IPair[] = [];
  /** the parameters in a definition, for these the TYPE is in a column */
  public readonly parameters: {first: number, last: number}[] = [];
  /** the first token behind the first line of the statement */
  private firstEnd = 0;
  /** the statement opens a block, so its other lines are indented by one more step than the block */
  private readonly opensBlock: boolean;
  private readonly groups: IGroup[] = [];
  private readonly index = new Map<AbstractToken, number>();
  /** calculations that are done together with the one around them */
  private readonly done = new Set<Node>();

  public constructor(statement: StatementNode, private readonly tokens: readonly AbstractToken[], private readonly full: boolean,
                     /** the first token of the statement itself, it is behind the colon or comma in a chain */
                     public readonly start: number,
                     /** the text in front of each token, only for the full format */
                     private readonly gaps: readonly string[] = [],
                     /** the column where the statement starts, only for the full format */
                     private readonly indent = 0,
                     /** the length of the text in front of the first token of the statement on the same line, like "DATA: " */
                     private readonly prefix = 0,
                     /** the ones that are too long for one line because of their column */
                     private readonly columns: readonly IColumn[] = []) {
    this.opensBlock = full && this.isOpeningBlock(statement);
    this.expected = tokens.map(() => ({}));
    this.partOf = tokens.map(() => undefined);
    tokens.forEach((t, i) => {
      if (i >= start) {
        this.index.set(t, i);
      }
    });
    if (full) {
      this.addDefinition(statement);
    }
    this.visit(statement.getChildren(), false);

    const last = tokens.length - 1;
    if (full && last > 0 && /^[.,]$/.test(tokens[last].getStr())) {
      this.expected[last].join = {blanks: 0, type: Join.KeepComment};
    }
    if (full) {
      this.splitGroups();
    }
  }

  /** the steps of a line behind a comment, "open" is the token that it is indented from */
  public findSteps(open: number, steps = 1): number {
    return this.opensBlock && open < this.firstEnd ? steps + 1 : steps;
  }

  private isOpeningBlock(statement: StatementNode): boolean {
    const type = statement.get();
    return type instanceof Statements.If
      || type instanceof Statements.ElseIf
      || type instanceof Statements.While
      || type instanceof Statements.Loop
      || type instanceof Statements.LoopAtScreen
      || type instanceof Statements.Do
      || type instanceof Statements.When
      || type instanceof Statements.WhenType
      || type instanceof Statements.Catch
      || type instanceof Statements.SelectLoop
      || type instanceof Statements.WithLoop
      || type instanceof Statements.Provide
      || type instanceof Statements.Form
      || type instanceof Statements.FunctionModule
      || type instanceof Statements.MethodImplementation
      || type instanceof Statements.AtSelectionScreen;
  }

  private visit(nodes: readonly Node[], isInTemplate: boolean) {
    for (const node of nodes) {
      if (node instanceof TokenNode) {
        continue;
      }
      const count = this.groups.length;
      const bracket = this.findBracket(node);
      if (bracket) {
        this.addBracket(bracket);
      } else if (this.isCondition(node)) {
        this.addCondition(node);
      }
      if (this.full) {
        this.addCalculation(node);
        const groupBy = this.findGroupBy(node);
        const type = node.get();
        if (groupBy) {
          this.addBracket(groupBy);
        } else if (this.isSections(node)) {
          this.addSections([node]);
        } else if (type instanceof Expressions.Select
            || type instanceof Expressions.SelectCTE
            || type instanceof Expressions.SQLSetOpGroup) {
          this.addSelect(node);
        }
      }
      this.groups.slice(count).forEach(g => g.isInTemplate = isInTemplate);
      this.visit(node.getChildren(), isInTemplate || node.get() instanceof Expressions.StringTemplate);
    }
  }

  /** the parts are only on lines of their own if this is needed, the line breaks in the source do not matter */
  private addGroup(parts: readonly IPart[], first: number, last: number, open: number,
                   options: {close?: number, isSplit?: boolean, isOuter?: boolean} = {}) {
    if (parts.length > 0 || options.close !== undefined) {
      this.groups.push({
        first,
        last,
        parts,
        open,
        close: options.close,
        isSplit: options.isSplit === true || (options.isOuter === true && this.hasComment(first + 1, last)),
        isOuter: options.isOuter === true,
        isInTemplate: false,
      });
    }
  }

  private hasComment(first: number, last: number): boolean {
    return this.gaps.slice(first, last + 1).some(g => g.trim() !== "");
  }

  /** the groups are in the order of the source, with the outer ones first */
  private splitGroups() {
    for (;;) {
      this.splitOuterGroups();
      this.applyGroups();
      const lines = this.findLines();
      const group = this.findNextGroup(this.addColumns(lines), MAX_LINE, false) ?? this.findNextGroup(lines, MAX_ABAP_LINE, true);
      if (group === undefined) {
        this.breakLongLine(lines);
        return;
      }
      group.isSplit = true;
    }
  }

  private splitOuterGroups() {
    for (const outer of [...this.groups].reverse()) {
      outer.isSplit = outer.isSplit || (outer.isOuter
        && this.groups.some(g => g !== outer && g.isSplit && g.first >= outer.first && g.last <= outer.last));
    }
  }

  private applyGroups() {
    this.expected.forEach(e => e.line = undefined);
    this.partOf.fill(undefined);
    for (const group of this.groups) {
      if (group.isSplit) {
        this.addParts(group.parts, group.open, group.close ?? group.last + 1);
        if (group.close !== undefined) {
          this.expected[group.close].line = {open: group.open, steps: 0};
        }
      }
    }

    this.firstEnd = this.tokens.findIndex((_, i) => i > this.start
      && (this.expected[i].line !== undefined || (this.gaps[i].includes("\n") && this.gaps[i].trim() !== "")));
    // the content of a bracket is not affected, the closing one separates it from the block
    for (const group of this.groups.filter(g => g.isSplit && g.close === undefined)) {
      for (const part of group.parts) {
        const line = this.expected[this.index.get(part.first)!].line;
        if (line !== undefined && "open" in line && line.open === group.open) {
          line.steps = this.findSteps(group.open, part.steps);
        }
      }
    }
  }

  /** the tokens at the start of the lines, with the column where the line ends */
  private findLines(): {start: number, end: number}[] {
    const lines = [{start: this.start, end: this.indent + this.prefix}];
    const indents: number[] = [];
    for (let i = this.start; i < this.tokens.length; i++) {
      const {line, join} = this.expected[i];
      const gap = this.gaps[i];
      const isEnd = i === this.tokens.length - 1;
      let indent = indents[i - 1] ?? this.indent;
      if (i > this.start && line !== undefined && "open" in line) {
        indent = (indents[line.open] ?? this.indent) + line.steps * STEP;
        lines.push({start: i, end: indent});
      } else if (i > this.start && gap.includes("\n") && gap.trim() !== "") {
        indent = isEnd ? this.indent : (indents[this.partOf[i] ?? this.start] ?? this.indent)
          + this.findSteps(this.partOf[i] ?? this.start) * STEP;
        lines.push({start: i, end: indent});
      } else if (i > this.start) {
        lines[lines.length - 1].end += join?.blanks ?? (gap === "" ? 0 : 1);
        lines[lines.length - 1].end += gap.trim() === "" ? 0 : gap.trim().length + 1;
      }
      indents[i] = indent;
      lines[lines.length - 1].end += this.tokens[i].getStr().length;
    }
    return lines;
  }

  /** something with more than one line is not in the column, so no blanks are added */
  private addColumns(lines: readonly {start: number, end: number}[]) {
    return lines.map((l, i) => {
      const next = lines[i + 1]?.start ?? this.tokens.length;
      const column = this.columns.find(c => c.first === l.start && c.last < next);
      return {start: l.start, end: l.end + (column?.blanks ?? 0)};
    });
  }

  /** the outermost group with a line break in the first line that is too long, or the longest one if these are next to each other */
  private findNextGroup(lines: readonly {start: number, end: number}[], max: number, isInTemplate: boolean): IGroup | undefined {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].end <= max) {
        continue;
      }
      const next = lines[i + 1]?.start ?? this.tokens.length;
      const isOnLine = (t: number | undefined) => t !== undefined && t > lines[i].start && t < next;
      const found = this.groups.filter(g => g.isSplit === false && (isInTemplate || g.isInTemplate === false)
        && (isOnLine(g.close) || g.parts.some(p => isOnLine(this.index.get(p.first)))));
      const outer = found.filter((g, j) => found.every((o, k) => k >= j || g.first < o.first || g.last > o.last));
      if (outer.length > 0) {
        return outer.reduce((longest, g) => this.findLength(g) > this.findLength(longest) ? g : longest);
      }
    }
    return undefined;
  }

  private findLength(group: IGroup): number {
    return this.tokens.slice(group.first, group.last + 1).reduce((sum, t) => sum + t.getStr().length + 1, 0);
  }

  /** there are no groups left, this is only done if the code is not valid otherwise */
  private breakLongLine(lines: readonly {start: number, end: number}[]) {
    lines.filter(l => l.end > MAX_ABAP_LINE).forEach(line => {
      let column = this.indent;
      const next = lines[lines.indexOf(line) + 1]?.start ?? this.tokens.length;
      for (let i = line.start; i < next; i++) {
        const length = this.tokens[i].getStr().length + 1;
        if (column + length > MAX_LINE && i > line.start && this.gaps[i] !== "" && this.expected[i].join === undefined) {
          this.expected[i].line = {open: this.start, steps: 2};
          column = this.indent + 2 * STEP;
        }
        column += length;
      }
    });
  }

  private isSections(node: Node): boolean {
    const type = node.get();
    return type instanceof Expressions.MethodParameters
      || type instanceof Expressions.FunctionParameters
      || type instanceof Expressions.ReceiveParameters;
  }

  /** the tokens fit into one line, and there are no comments or several sections in it */
  private isShort(first: number, last: number, nodes: readonly Node[]): boolean {
    let length = 0;
    for (let i = first; i <= last; i++) {
      length += this.tokens[i].getStr().length + (i > first && this.gaps[i] !== "" ? 1 : 0);
    }
    // the last one is in front of the closing bracket
    return length <= MAX_LIST && this.hasComment(first, last + (this.tokens[last + 1]?.getStr().match(/^[)\]]$/) ? 1 : 0)) === false
      && this.countSections(nodes) < 2;
  }

  /** the largest number of words like EXPORTING in one call */
  private countSections(nodes: readonly Node[]): number {
    const own = nodes.filter(n => n instanceof TokenNode && this.isSectionWord(n)).length;
    return Math.max(own, ...nodes.map(n => n instanceof TokenNode ? 0 : this.countSections(n.getChildren())));
  }

  private isSectionWord(node: Node): boolean {
    return node instanceof TokenNode && !(node instanceof TokenNodeRegex)
      && /^(IMPORTING|EXPORTING|CHANGING|RETURNING|RECEIVING|RAISING|EXCEPTIONS|TABLES|USING|FILTERS)$/i.test(node.getFirstToken().getStr());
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
    const calculation = this.full && node.get() instanceof Expressions.Source
      ? children.findIndex((c, i) => i > 0 && c.get() instanceof Expressions.Source
        && children[i - 1].getFirstToken() instanceof WParenLeftW) : -1;
    if (condition > 0) {
      open = condition - 1;
    } else if (calculation > 0) {
      open = calculation - 1;
    } else if (this.full && node.get() instanceof Expressions.Throw) {
      open = children.findIndex(c => c instanceof TokenNode && c.getFirstToken().getStr() === "(");
    } else if (this.full && (node.get() instanceof Expressions.SQLSetOpGroup || node.get() instanceof Expressions.TableExpression)) {
      open = 0;
    } else if (!(node.get() instanceof Expressions.MethodCallParam || node.get() instanceof Expressions.ValueBodyLine)) {
      // a constructor expression
      open = children.findIndex(c => c.get() instanceof Expressions.TypeNameOrInfer) + 1;
      if (open === 0) {
        return undefined;
      }
    }
    const end = node.get() instanceof Expressions.TableExpression ? "]" : ")";
    const close = children.findIndex((c, i) => i > open && c instanceof TokenNode && c.getFirstToken().getStr() === end);
    if (close < 0 || /^[([]$/.test(children[open].getFirstToken().getStr()) === false) {
      return undefined;
    }
    return {
      open: children[open].getFirstToken(),
      close: children[close].getFirstToken(),
      content: children.slice(open + 1, close),
      isCalculation: calculation > 0,
      isList: !(condition > 0 || calculation > 0 || node.get() instanceof Expressions.SQLSetOpGroup),
    };
  }

  private addBracket(bracket: IBracket) {
    const open = this.index.get(bracket.open);
    const close = this.index.get(bracket.close);
    if (open === undefined || close === undefined) {
      return; // in front of the colon of a chained statement
    } else if (this.full === false && this.tokens[open].getRow() === this.tokens[close].getRow()) {
      return;
    }

    const parts = this.findParts(bracket.content);
    if (bracket.isCalculation) {
      const operators = this.findCalculationOperators(bracket.content[0]);
      parts.push(...operators);
      this.joinOperands(operators);
    }
    if (this.full) {
      bracket.content.filter(c => this.isCondition(c) || this.isSections(c)).forEach(c => this.done.add(c));
      if (open + 1 < close || this.hasComment(close, close)) {
        this.addGroup(parts, open, close, open, {
          close,
          isSplit: bracket.isList && this.isShort(open + 1, close - 1, bracket.content) === false,
          isOuter: bracket.isList === false,
        });
      }
    } else {
      this.addParts(parts, open, close);
      this.expected[close].line = {open, steps: 0};
    }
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

  /** a condition that is not alone in a bracket, each AND and OR starts a line if it is too long for one line */
  private addCondition(node: ExpressionNode) {
    const first = this.index.get(node.getFirstToken());
    const last = this.index.get(node.getLastToken());
    if (first === undefined || last === undefined || first === this.start || this.done.has(node)) {
      return; // the last one is a condition in a bracket
    }
    const operators = this.findOperators(node);
    this.addGroup(operators, first, last, first - 1, {isOuter: true});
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
      this.expected[this.index.get(o.last ?? o.first)! + 1].join = {blanks: 1, type: Join.KeepComment};
    }
  }

  /** the operators of a calculation or concatenation start a line if it is too long for one line */
  private addCalculation(node: ExpressionNode) {
    if (this.done.has(node)) {
      return;
    }
    const operators = this.findCalculationOperators(node);
    const first = this.index.get(node.getFirstToken());
    if (operators.length > 0 && first !== undefined) {
      this.addGroup(operators, first, this.index.get(node.getLastToken())!, first, {isOuter: true});
      this.joinOperands(operators);
    }
  }

  /** the ones that are done last, in "a * b + c * d" it is the plus */
  private findCalculationOperators(calculation: Node): IPart[] {
    const operators: Node[] = [];
    if (calculation.get() instanceof Expressions.ConcatenatedConstant) {
      operators.push(...(calculation.getChildren() as readonly Node[]).filter(c => c.getFirstToken().getStr() === "&"));
    }
    // "a + b + c" is a source with the operand a, the operator and the source "b + c"
    let source: Node | undefined = calculation;
    while (source?.get() instanceof Expressions.Source) {
      this.done.add(source);
      const children = source.getChildren() as readonly Node[];
      const operator: Node | undefined = children[children.length - 2];
      if (operator && (operator.get() instanceof Expressions.ArithOperator || /^&&?$/.test(operator.getFirstToken().getStr()))) {
        operators.push(operator);
        source = children[children.length - 1];
      } else {
        source = undefined;
      }
    }
    const last = operators.filter(o => /^([+-]|&&?)$/.test(o.getFirstToken().getStr()));
    return (last.length > 0 ? last : operators)
      .map(o => ({first: o.getFirstToken(), last: o.getLastToken(), steps: 1}))
      .filter(o => this.index.has(o.first));
  }

  /** the clauses of a SELECT, and its fields if these are not on one line */
  private addSelect(node: ExpressionNode) {
    const select = node.findDirectTokenByText("SELECT");
    const first = select ? this.index.get(select) : undefined;
    const last = this.index.get(node.getLastToken());
    if (first === undefined || last === undefined) {
      return;
    }

    const parts: IPart[] = [];
    const add = (nodes: readonly Node[], outer: number) => {
      let depth = outer;
      nodes.forEach((c, i) => {
        const type = c.get();
        if (type instanceof Expressions.SQLFieldList
            || type instanceof Expressions.SQLFieldListLoop
            || type instanceof Expressions.SQLFieldListLoopGreedy) {
          const fields = this.findFields(c, depth + 2);
          if (this.isShort(this.index.get(c.getFirstToken())!, this.index.get(c.getLastToken())!, []) === false) {
            parts.push(...fields);
          }
          return;
        }
        if (c instanceof TokenNode && c.getFirstToken() !== select && /^SELECT$/i.test(c.getFirstToken().getStr())) {
          // behind UNION, its clauses are indented from there
          parts.push({first: c.getFirstToken(), steps: 1});
          depth = 1;
        } else if (c instanceof TokenNode && /^(UNION|INTERSECT|EXCEPT)$/i.test(c.getFirstToken().getStr())) {
          parts.push({first: c.getFirstToken(), steps: 1});
          depth = 0;
        } else if (type instanceof Expressions.SQLJoin || this.isClause(c, nodes[i - 1])) {
          parts.push({first: c.getFirstToken(), steps: depth + 1});
        }
        if (type instanceof Expressions.SQLFrom
            || type instanceof Expressions.SQLFromBody
            || type instanceof Expressions.SQLJoin
            || type instanceof Expressions.SQLSetOp
            || type instanceof Expressions.SQLFields
            || type instanceof Expressions.SQLFieldsLoop) {
          add(c.getChildren() as readonly Node[], depth);
        }
      });
    };
    add(node.getChildren() as readonly Node[], 0);
    this.addGroup(parts, first, last - (node.get() instanceof Expressions.SQLSetOpGroup ? 1 : 0), first, {isOuter: true});
  }

  private isClause(node: Node, previous: Node | undefined): boolean {
    const type = node.get();
    return type instanceof Expressions.SQLFrom
      || type instanceof Expressions.SQLFields
      || type instanceof Expressions.SQLFieldsLoop
      || type instanceof Expressions.SQLForAllEntries
      || type instanceof Expressions.SQLIntoTable
      || type instanceof Expressions.SQLIntoStructure
      || type instanceof Expressions.SQLIntoList
      || type instanceof Expressions.SQLUpTo
      || type instanceof Expressions.SQLOffset
      || type instanceof Expressions.SQLGroupBy
      || type instanceof Expressions.SQLHaving
      || type instanceof Expressions.SQLOrderBy
      || type instanceof Expressions.SQLOptions
      || (node instanceof TokenNode && previous !== undefined && node.getFirstToken().getStr().toUpperCase() === "WHERE");
  }

  private findFields(list: Node, steps: number): IPart[] {
    const children = list.getChildren() as readonly Node[];
    if (children.length === 1 && children[0].get() instanceof Expressions.SQLFieldList) {
      return this.findFields(children[0], steps);
    }
    const parts: IPart[] = [];
    children.forEach((c, i) => {
      const type = c.get();
      const previous = children[i - 1]?.getLastToken().getStr();
      const isComma = c instanceof TokenNode && c.getFirstToken().getStr() === ",";
      if (isComma) {
        this.expected[this.index.get(c.getFirstToken())!].join = {blanks: 0, type: Join.KeepComment};
      } else if (i === 0 || previous === ","
          || (previous !== "(" && previous !== "@"
          && (type instanceof Expressions.SQLField
          || type instanceof Expressions.SQLFieldName
          || type instanceof Expressions.Constant))) {
        parts.push({first: c.getFirstToken(), steps});
      }
    });
    return parts;
  }

  /** the parameters of statements that are not in brackets */
  private findSectionList(statement: StatementNode): readonly Node[] | undefined {
    const type = statement.get();
    const children = statement.getChildren() as readonly Node[];
    if (type instanceof Statements.MethodDef) {
      // the other forms, like FOR READ, have IMPORTING too, but no list of parameters
      return children.filter(c => c instanceof ExpressionNode && this.isParameterList(c));
    } else if (type instanceof Statements.Events
        || type instanceof Statements.Form
        || type instanceof Statements.Perform
        || type instanceof Statements.CreateObject
        || type instanceof Statements.Raise
        || type instanceof Statements.RaiseEvent
        || type instanceof Statements.GetBadi
        || type instanceof Statements.CallDatabase) {
      return children;
    }
    return undefined;
  }

  /** statements with parameters or clauses that are not in brackets */
  private addDefinition(statement: StatementNode) {
    const type = statement.get();
    const children = statement.getChildren() as readonly Node[];
    const list = this.findSectionList(statement);
    if (list) {
      this.addSections(list, type instanceof Statements.MethodDef
        || type instanceof Statements.Events
        || type instanceof Statements.Form);
    }
    if (type instanceof Statements.When) {
      const last = this.index.get(statement.getLastToken())! - 1;
      this.addGroup(children.filter(c => c.get() instanceof Expressions.Or).map(c => ({first: c.getFirstToken(), steps: 1})),
                    this.start, last, this.start, {isOuter: true});
    } else if (type instanceof Statements.Loop
        || type instanceof Statements.ReadTable
        || type instanceof Statements.DeleteInternal
        || type instanceof Statements.ModifyInternal) {
      this.addClauses(statement);
    } else if (type instanceof Statements.With || type instanceof Statements.WithLoop) {
      children.forEach((c, i) => {
        if (c.get() instanceof Expressions.SelectCTE) {
          const open = children[i - 1].getFirstToken();
          this.addBracket({open, close: children[i + 1].getFirstToken(), content: [c], isCalculation: false, isList: false});
        }
      });
    } else if (this.isDeclaration(statement)) {
      this.addDeclaration(statement);
    } else {
      this.addWords(statement);
    }
  }

  /** the additions behind the type start a line if the declaration is too long for one line */
  private addDeclaration(statement: StatementNode) {
    const parts: IPart[] = [];
    const lists: Node[][] = [];
    const add = (nodes: readonly Node[]) => {
      nodes.forEach((n, i) => {
        const type = n.get();
        // a name like "value" is a TokenNodeRegex
        const words = [n, nodes[i + 1]].map(w => w instanceof TokenNode && !(w instanceof TokenNodeRegex)
          ? w.getFirstToken().getStr().toUpperCase() : "").join(" ");
        if (type instanceof Expressions.TypeTableKey) {
          parts.push({first: n.getFirstToken(), steps: 1});
          lists.push((n.getChildren() as readonly Node[]).filter(c => c.get() instanceof Expressions.FieldSub));
        } else if (type instanceof Expressions.Value || /^(WITH HEADER|INITIAL SIZE|VALUE .*|READ|READ .*)$/.test(words)) {
          parts.push({first: n.getFirstToken(), steps: 1});
        } else if (n instanceof ExpressionNode) {
          add(n.getChildren() as readonly Node[]);
        }
      });
    };
    add(statement.getChildren() as readonly Node[]);

    const inStatement = parts.filter(p => (this.index.get(p.first) ?? this.start) > this.start);
    this.addGroup(inStatement, this.start, this.tokens.length - 2, this.start, {isOuter: true});
    for (const list of lists.filter(l => l.length > 0)) {
      const first = this.index.get(list[0].getFirstToken());
      const last = this.index.get(list[list.length - 1].getLastToken());
      if (first !== undefined && last !== undefined) {
        this.addGroup(list.map(c => ({first: c.getFirstToken(), steps: 2})), first, last, this.start,
                      {isSplit: this.isShort(first, last, list) === false});
      }
    }
  }

  /** the words and operands of a statement, without the content of its expressions */
  private flatten(nodes: readonly Node[]): Node[] {
    return nodes.flatMap(n => {
      const type = n.get();
      const isOpen = n instanceof ExpressionNode
        && !(type instanceof Expressions.Source || type instanceof Expressions.Target || type instanceof Expressions.Cond
        || type instanceof Expressions.SQLCond || type instanceof Expressions.Select || type instanceof Expressions.Dynamic
        || type instanceof Expressions.MethodCallParam || type instanceof Expressions.MethodCallChain
        || type instanceof Expressions.StringTemplate || this.isParameterList(n) || this.isSections(n) || this.isSectionWord(n))
        && n.getChildren().some(c => c instanceof TokenNode && !(c instanceof TokenNodeRegex) && /^\w{2,}$/.test(c.getFirstToken().getStr()));
      return isOpen ? this.flatten(n.getChildren() as readonly Node[]) : [n];
    });
  }

  /** for all other statements, a word behind an operand starts a clause, as in "REPLACE a IN b WITH c" */
  private addWords(statement: StatementNode) {
    const isWord = (n: Node | undefined) => n instanceof TokenNode && !(n instanceof TokenNodeRegex)
      && /^\w{2,}/.test(n.getFirstToken().getStr());
    const nodes = this.flatten(statement.getChildren() as readonly Node[]);
    const sections = nodes.findIndex(n => this.isSectionWord(n) || this.isParameterList(n) || this.isSections(n));
    const own = this.findSectionList(statement) || sections >= 0 && nodes[sections] instanceof ExpressionNode
      ? nodes.slice(0, sections < 0 ? undefined : sections) : nodes;

    const clauses: IPart[] = [];
    const operands: IPart[][] = [[]];
    own.forEach((n, i) => {
      const position = this.index.get(n.getFirstToken());
      if (position === undefined || position === this.start || /^[.,:]$/.test(n.getFirstToken().getStr())) {
        return;
      } else if (isWord(n)) {
        // between the parts of AUTHORITY-CHECK there are no blanks
        if (this.gaps[position] !== "" && this.isClauseWord(statement, own, i, isWord(own[i - 1]))) {
          clauses.push({first: n.getFirstToken(), steps: 1});
        }
        operands.push([]);
      } else if (n instanceof ExpressionNode || n instanceof TokenNodeRegex) {
        operands[operands.length - 1].push({first: n.getFirstToken(), steps: 2});
      } else {
        operands.push([]); // an operator
      }
    });

    const last = own.length > 0 ? this.index.get(own[own.length - 1].getLastToken()) : undefined;
    if (last !== undefined) {
      const end = last === this.tokens.length - 1 ? last - 1 : last;
      this.addGroup(clauses, this.start, end, this.start);
      operands.filter(o => o.length > 1).forEach(o => this.addGroup(o, this.index.get(o[0].first)!, end, this.start));
    }
  }

  private isClauseWord(statement: StatementNode, nodes: readonly Node[], i: number, isBehindWord: boolean): boolean {
    const [previous, word, next] = [i - 1, i, i + 1].map(j => nodes[j]?.getFirstToken().getStr().toUpperCase());
    if (statement.get() instanceof Statements.AuthorityCheck) {
      return word === "ID" || word === "FOR";
    } else if (statement.get() instanceof Statements.ClassDefinition) {
      return /^(INHERITING|FINAL|ABSTRACT|CREATE|FOR|RISK|DURATION|SHARED|GLOBAL)$/.test(word)
        || (word === "PUBLIC" && previous !== "CREATE")
        || (word === "FRIENDS" && previous !== "GLOBAL");
    }
    // the previous clause ends with a word, as in "IGNORING CASE RESULTS tab"
    const isBehindClause = i > 1 && /^(CASE|MODE|BLANKS|INPUT|OUTPUT|APPENDING|LINEFEED|DEFAULT|ERRORS|RETURN)$/.test(previous)
      && /^(ON|OFF)$/.test(word) === false;
    return (isBehindWord === false || isBehindClause)
      && (/^(OF|AS|AND|OR|EQUIV|NOT|IS|EQ|NE|GT|LT|GE|LE)$/.test(word) === false || (word === "AND" && next === "RETURN"));
  }

  private isDeclaration(statement: StatementNode): boolean {
    const type = statement.get();
    return type instanceof Statements.Type
      || type instanceof Statements.TypeEnum
      || type instanceof Statements.Data
      || type instanceof Statements.ClassData
      || type instanceof Statements.Static
      || type instanceof Statements.Constant
      || type instanceof Statements.FieldSymbol;
  }

  /** the components behind WITH KEY and so on */
  private findKeys(statement: StatementNode) {
    if (!(statement.get() instanceof Statements.ReadTable || statement.get() instanceof Statements.DeleteInternal)) {
      return undefined;
    }
    const nodes = (statement.getChildren() as readonly Node[]).filter(c => c.get() instanceof Expressions.ComponentCompareSimple
      || c.get() instanceof Expressions.ComponentCompare);
    const first = nodes.length > 0 ? this.index.get(nodes[0].getFirstToken()) : undefined;
    const last = nodes.length > 0 ? this.index.get(nodes[nodes.length - 1].getLastToken()) : undefined;
    return first === undefined || last === undefined ? undefined : {first, last, nodes};
  }

  /** the statements for internal tables */
  private addClauses(statement: StatementNode) {
    const children = statement.getChildren() as readonly Node[];
    let end = this.tokens.length;
    if (/^[.,]$/.test(this.tokens[end - 1].getStr())) {
      end--;
    }
    const keys = this.findKeys(statement);
    const hasLongKey = keys !== undefined && this.isShort(keys.first, keys.last, keys.nodes) === false;

    const parts: IPart[] = [];
    const words = children.map(c => c instanceof TokenNode && !(c instanceof TokenNodeRegex) ? c.getFirstToken().getStr().toUpperCase() : "");
    let clause = "";
    children.forEach((c, i) => {
      const first = this.index.get(c.getFirstToken());
      if (first === undefined || first === this.start || first >= end) {
        return;
      }
      const type = c.get();
      const isTarget = type instanceof Expressions.LoopTarget
        || type instanceof Expressions.ReadTableTarget
        || /^(ASSIGNING|REFERENCE)$/.test(words[i])
        || (words[i] === "FROM" && statement.get() instanceof Statements.ModifyInternal);
      const isClause = isTarget
        || /^(WHERE|USING|INDEX|WITH|COMPARING|TRANSPORTING|BINARY|STEP)$/.test(words[i])
        || (words[i] === "GROUP" && words[i + 1] === "BY")
        || (words[i] === "FROM" && words[i - 1] !== "DUPLICATES")
        || (words[i] === "TO" && clause !== "FROM");

      if (isClause && (isTarget === false || clause !== "")) {
        parts.push({first: c.getFirstToken(), steps: 1});
      } else if (type instanceof Expressions.ComponentCompareSimple || type instanceof Expressions.ComponentCompare) {
        if (hasLongKey === false) {
          return;
        } else if (type instanceof Expressions.ComponentCompare) {
          parts.push({first: c.getFirstToken(), steps: 2});
        } else {
          parts.push(...this.findComponents(c.getChildren() as readonly Node[], 2));
        }
      }
      if (isClause) {
        clause = isTarget ? "target" : words[i];
      }

      if (type instanceof Expressions.LoopGroupBy) {
        const target = c.getChildren().find(n => n.get() instanceof Expressions.LoopGroupByTarget && n.getChildren().length > 0);
        if (target) {
          parts.push({first: target.getFirstToken(), steps: 1});
        }
      }
    });
    this.addGroup(parts, this.start, end - 1, this.start, {isSplit: hasLongKey, isOuter: true});
  }

  /** the components of GROUP BY ( ... ) */
  private findGroupBy(node: ExpressionNode): IBracket | undefined {
    const children = node.getChildren() as readonly Node[];
    const content = children.filter(c => c.get() instanceof Expressions.LoopGroupByComponent);
    if (content.length === 0) {
      return undefined;
    }
    const open = children.indexOf(content[0]) - 1;
    return {
      open: children[open].getFirstToken(),
      close: children[open + content.length + 1].getFirstToken(),
      content,
      isCalculation: false,
      isList: true,
    };
  }

  /** the ones like "a = 1 b = 2", which are not in an expression of their own */
  private findComponents(nodes: readonly Node[], steps: number): IPart[] {
    const parts: IPart[] = [];
    nodes.forEach((c, i) => {
      if (nodes[i + 1] instanceof TokenNode && nodes[i + 1].getFirstToken().getStr() === "=") {
        parts.push({first: c.getFirstToken(), steps});
        this.addBlank(nodes[i + 1]);
        this.addBlank(nodes[i + 2]);
        this.addPair(c, nodes[i + 1], nodes[i + 2]);
      }
    });
    return parts;
  }

  private isParameterList(node: Node): boolean {
    const type = node.get();
    return type instanceof Expressions.MethodDefImporting
      || type instanceof Expressions.MethodDefExporting
      || type instanceof Expressions.MethodDefChanging
      || type instanceof Expressions.MethodDefReturning
      || type instanceof Expressions.MethodDefRaising
      || type instanceof Expressions.MethodDefExceptions
      || type instanceof Expressions.EventHandler
      || type instanceof Expressions.FormTables
      || type instanceof Expressions.FormUsing
      || type instanceof Expressions.FormChanging
      || type instanceof Expressions.FormRaising
      || type instanceof Expressions.PerformTables
      || type instanceof Expressions.PerformUsing
      || type instanceof Expressions.PerformChanging
      || type instanceof Expressions.MethodParameters
      || type instanceof Expressions.FunctionParameters
      || type instanceof Expressions.ReceiveParameters
      || type instanceof Expressions.ParameterListS
      || type instanceof Expressions.ParameterListT
      || type instanceof Expressions.ParameterListExceptions
      || type instanceof Expressions.FunctionExporting
      || type instanceof Expressions.FunctionParameterListT;
  }

  private isParameter(node: Node): boolean {
    const type = node.get();
    return type instanceof Expressions.ParameterS
      || type instanceof Expressions.ParameterT
      || type instanceof Expressions.ParameterException
      || type instanceof Expressions.FunctionExportingParameter
      || type instanceof Expressions.FunctionParameterT
      || type instanceof Expressions.MethodParam
      || type instanceof Expressions.MethodParamOptional
      || type instanceof Expressions.MethodParamName
      || type instanceof Expressions.FormParam
      || type instanceof Expressions.ClassName
      || type instanceof Expressions.NamespaceSimpleName
      || type instanceof Expressions.SimpleSource3
      || type instanceof Expressions.Source
      || type instanceof Expressions.Target
      || type instanceof Expressions.Field
      || (node instanceof TokenNode && /^(!?VALUE|!?REFERENCE|RESUMABLE|PREFERRED)$/i.test(node.getFirstToken().getStr()));
  }

  /** words like EXPORTING, each followed by parameters, that are not in a bracket */
  private findSections(list: readonly Node[]): {parts: IPart[], end: number, nodes: Node[]} | undefined {
    const flatten = (nodes: readonly Node[]): Node[] => nodes.flatMap(
      n => this.isParameterList(n) ? flatten(n.getChildren() as readonly Node[]) : [n]);
    const nodes = flatten(list);

    const parts: IPart[] = [];
    let last: AbstractToken | undefined = undefined;
    let inSection = false;
    nodes.forEach((node, i) => {
      const str = node.getFirstToken().getStr();
      const isWord = node instanceof TokenNode && !(node instanceof TokenNodeRegex);
      if (this.isSectionWord(node) && nodes[i + 1]?.getFirstToken().getStr().toUpperCase() !== "MESSAGE") {
        parts.push({first: node.getFirstToken(), steps: 1});
        inSection = true;
      } else if (isWord && /^(IF|ON|LEVEL|PARAMETER-TABLE|EXCEPTION-TABLE)$/i.test(str)) {
        inSection = false; // additions of PERFORM and CREATE OBJECT
      } else if (inSection && this.isParameter(node) && nodes[i - 1].getLastToken().getStr() !== "(") {
        parts.push({first: node.getFirstToken(), steps: 2});
      }
      if (inSection) {
        last = node.getLastToken();
      }
    });

    let end = last === undefined ? undefined : this.index.get(last);
    if (parts.length === 0 || end === undefined || (this.index.get(parts[0].first) ?? this.start) <= this.start) {
      return undefined;
    }
    if (/^[.,]$/.test(this.tokens[end].getStr())) {
      end--;
    }
    return {parts, end, nodes};
  }

  /** DEFAULT and OPTIONAL start a line if the parameter is too long for one line */
  private addParameters(sections: {parts: readonly IPart[], end: number, nodes: readonly Node[]}) {
    sections.parts.forEach((part, i) => {
      if (part.steps !== 2) {
        return;
      }
      const next = sections.parts[i + 1];
      const first = this.index.get(part.first)!;
      const last = next ? this.index.get(next.first)! - 1 : sections.end;
      this.parameters.push({first, last});

      const node = sections.nodes.find(n => n.getFirstToken() === part.first);
      if (node instanceof ExpressionNode) {
        const additions = [node.findFirstExpression(Expressions.Default)?.getFirstToken(), node.findDirectTokenByText("OPTIONAL")];
        this.addGroup(additions.filter(t => t !== undefined).map(t => ({first: t, steps: 3})), first, last, this.start);
      }
    });
  }

  private addSections(list: readonly Node[], isDefinition = false) {
    const sections = this.findSections(list);
    if (sections === undefined) {
      return;
    }
    const first = this.index.get(sections.parts[0].first)!;
    if (list.some(n => this.done.has(n))) {
      return; // it is in a bracket
    }
    this.addGroup(sections.parts, first, sections.end, this.start, {isSplit: this.isShort(first, sections.end, sections.nodes) === false});
    if (isDefinition) {
      this.addParameters(sections);
    }
    this.addAssignments(sections.nodes);
  }

  /** the arguments in the order of the source */
  private findParts(nodes: readonly Node[]): IPart[] {
    const parts: IPart[] = [];
    const add = (node: Node, steps = 1) => parts.push({first: node.getFirstToken(), steps});

    if (nodes.some((n, i) => nodes[i + 1] instanceof TokenNode && nodes[i + 1].getFirstToken().getStr() === "="
        && (n.get() instanceof Expressions.ComponentChainSimple || n.get() instanceof Expressions.Dynamic))) {
      // a table expression
      const components = this.findComponents(nodes, 1);
      if (components[0].first !== nodes[0].getFirstToken()) {
        add(nodes[0]);
      }
      return [...parts, ...components];
    }

    nodes.forEach((node, i) => {
      const type = node.get();
      if (this.full && type instanceof Expressions.CorrespondingBody) {
        (node.getChildren() as readonly Node[]).forEach((c, j) => {
          if (c.get() instanceof Expressions.CorrespondingBodyMapping) {
            const mapping = c.getChildren() as readonly Node[];
            mapping.forEach((m, k) => {
              const isNested = m instanceof TokenNode && m.getFirstToken().getStr() === "(";
              const isName = m.get() instanceof Expressions.ComponentName && mapping[k - 1].getFirstToken().getStr() !== "(";
              if (k === 0) {
                add(m);
              } else if (isNested || isName) {
                add(m, 2);
              }
              if (isName) {
                // the value ends in front of the next name
                const next = mapping.findIndex((n, l) => l > k + 1
                  && (n.get() instanceof Expressions.ComponentName || n.getFirstToken().getStr() === "("));
                this.addPair(m, mapping[k + 1], mapping[(next < 0 ? mapping.length : next) - 1]);
              }
            });
          } else if (j === 0 || (c instanceof TokenNode && /^EXCEPT$/i.test(c.getFirstToken().getStr()))) {
            add(c);
          }
        });
      } else if (i === 0 && this.isCondition(node)) {
        const operators = this.findOperators(node);
        add(node);
        parts.push(...operators);
        this.joinOperands(operators);
      } else if (type instanceof Expressions.MethodParameters) {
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
              || (this.full && c.getFirstToken().getStr().toUpperCase() === "GROUP"
                && node.getChildren()[j + 1]?.getFirstToken().getStr().toUpperCase() === "BY")
              || (c instanceof TokenNode && c.getFirstToken().getStr().toUpperCase() === "WHERE")) {
            add(c);
          }
        });
      } else if (i === 0
          || type instanceof Expressions.FieldAssignment
          || type instanceof Expressions.LoopGroupByComponent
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
            const isOperator = children[i - 1] instanceof TokenNode && (this.full === false || i > 1); // the first one is OTHERS
            const operator = isOperator ? children[i - 1] : c;
            this.addBlank(operator);
            this.addBlank(children[i + 1]);
            if (!(type instanceof Expressions.ReduceNext)) { // it can have more than one, and these are on one line
              this.addPair(children[0], operator, children[children.length - 1]);
            }
          }
        });
      } else if (type instanceof Expressions.LoopGroupByComponent) {
        const component = children[0].get() instanceof Expressions.ComponentCompareSingle
          ? children[0].getChildren() as readonly Node[] : children;
        this.addPair(component[0], component[1], component[component.length - 1]);
      } else {
        this.addAssignments(children);
      }
    }
  }

  private addPair(name: Node, operator: Node, value: Node) {
    const [first, equals, end] = [name.getFirstToken(), operator.getFirstToken(), value.getLastToken()].map(t => this.index.get(t));
    if (first !== undefined && equals !== undefined && end !== undefined) {
      this.pairs.push({name: first, operator: equals, end});
    }
  }

  private addBlank(node: Node | undefined) {
    const found = node ? this.index.get(node.getFirstToken()) : undefined;
    if (found !== undefined) {
      this.expected[found].join = {blanks: 1, type: Join.Strict};
    }
  }
}
