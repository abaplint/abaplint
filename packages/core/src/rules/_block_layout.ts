import {AbstractToken} from "../abap/1_lexer/tokens/abstract_token";
import {WParenLeftW} from "../abap/1_lexer/tokens";
import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import {ExpressionNode, StatementNode, TokenNode, TokenNodeRegex} from "../abap/nodes";

/** the layout that the rule block_indentation expects */

export const STEP = 2;

/** a list that is longer than this has a line for each of its parts, a shorter one is on one line */
const MAX_LIST = 60;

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

/** finds the layout of the brackets, conditions and parameters of one statement, positions are indexes of the tokens */
export class Layout {
  public readonly expected: IExpected[];
  /** the start of the innermost argument that the token is in, its other lines move together with it */
  public readonly partOf: (number | undefined)[];
  /** the ones in lists, for these the "=" is in a column */
  public readonly pairs: IPair[] = [];
  /** the tokens in short lists, there is no line break in front of them */
  public readonly joined = new Set<number>();
  /** the line of each token, without the line breaks in short lists */
  public readonly rows: readonly number[];
  private readonly index = new Map<AbstractToken, number>();
  /** calculations that are done together with the one around them */
  private readonly done = new Set<Node>();

  public constructor(statement: StatementNode, private readonly tokens: readonly AbstractToken[], private readonly full: boolean,
                     /** the first token of the statement itself, it is behind the colon or comma in a chain */
                     public readonly start: number,
                     /** the line of each token, these can be other lines than in the source, see findLayout */
                     rows: readonly number[],
                     /** the text in front of each token, only for the full format */
                     private readonly gaps: readonly string[] = []) {
    this.expected = tokens.map(() => ({}));
    this.partOf = tokens.map(() => undefined);
    tokens.forEach((t, i) => {
      if (i >= start) {
        this.index.set(t, i);
      }
    });
    if (full) {
      this.joinShortLists(statement);
    }
    let removed = 0;
    this.rows = rows.map((row, i) => {
      removed += this.joined.has(i) ? row - rows[i - 1] : 0;
      return row - removed;
    });
    if (full) {
      this.addDefinition(statement);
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
      this.visit(node.getChildren());
    }
  }

  private isSections(node: Node): boolean {
    const type = node.get();
    return type instanceof Expressions.MethodParameters
      || type instanceof Expressions.FunctionParameters
      || type instanceof Expressions.ReceiveParameters;
  }

  /** finds the lists that are on one line, this does not depend on the line breaks in the source */
  private joinShortLists(statement: StatementNode) {
    const join = (first: number | undefined, last: number | undefined, nodes: readonly Node[]) => {
      if (first !== undefined && last !== undefined && this.isShort(first, last, nodes)) {
        for (let i = first; i <= last; i++) {
          this.joined.add(i);
        }
        return true;
      }
      return false;
    };
    const joinSections = (list: readonly Node[]) => {
      const sections = this.findSections(list);
      if (sections) {
        join(this.index.get(sections.parts[0].first), sections.end, sections.nodes);
      }
    };
    const walk = (nodes: readonly Node[]) => {
      for (const node of nodes) {
        if (node instanceof TokenNode) {
          continue;
        }
        const bracket = this.findGroupBy(node) ?? this.findBracket(node);
        const close = bracket ? this.index.get(bracket.close) : undefined;
        if (bracket?.isList && close !== undefined && join(this.index.get(bracket.open)! + 1, close - 1, bracket.content)) {
          this.joined.add(close);
        }
        if (this.isSections(node)) {
          joinSections([node]);
        }
        walk(node.getChildren());
      }
    };

    const list = this.findSectionList(statement);
    if (list) {
      joinSections(list);
    }
    const keys = this.findKeys(statement);
    if (keys) {
      join(keys.first, keys.last, keys.nodes);
    }
    walk(statement.getChildren());
  }

  /** the tokens fit into one line, and there are no comments or several sections in it */
  private isShort(first: number, last: number, nodes: readonly Node[]): boolean {
    let length = 0;
    for (let i = first; i <= last; i++) {
      if (this.gaps[i].trim() !== "") {
        return false;
      }
      length += this.tokens[i].getStr().length + (i > first && this.gaps[i] !== "" ? 1 : 0);
    }
    // in front of the closing bracket
    return length <= MAX_LIST && (this.gaps[last + 1] ?? "").trim() === "" && this.countSections(nodes) < 2;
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
    } else if (this.full && bracket.isList ? this.joined.has(close) : this.rows[open] === this.rows[close]) {
      return;
    }

    const parts = this.findParts(bracket.content);
    if (bracket.isCalculation) {
      const operators = this.findCalculationOperators(bracket.content[0]);
      parts.push(...operators);
      this.joinOperands(operators);
    }
    this.addParts(parts, open, close);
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
      this.expected[this.index.get(o.last ?? o.first)! + 1].join = {blanks: 1, type: Join.KeepComment};
    }
  }

  private isAtLineBreak(first: number, last = first): boolean {
    return this.rows[first - 1] !== this.rows[first] || this.rows[last + 1] !== this.rows[last];
  }

  /** the operators of a calculation or concatenation that are at a line break start a line, the others stay where they are */
  private addCalculation(node: ExpressionNode) {
    if (this.done.has(node)) {
      return;
    }
    const operators = this.findCalculationOperators(node);
    const first = this.index.get(node.getFirstToken());
    if (operators.length > 0 && first !== undefined) {
      this.addParts(operators, first, this.index.get(node.getLastToken())! + 1);
      this.joinOperands(operators);
    }
  }

  /** the ones at a line break */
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
    return operators
      .map(o => ({first: o.getFirstToken(), last: o.getLastToken(), steps: 1}))
      .filter(o => this.index.has(o.first) && this.isAtLineBreak(this.index.get(o.first)!, this.index.get(o.last)!));
  }

  /** the clauses of a SELECT, and its fields if these are not on one line */
  private addSelect(node: ExpressionNode) {
    const select = node.findDirectTokenByText("SELECT");
    const first = select ? this.index.get(select) : undefined;
    const last = this.index.get(node.getLastToken());
    if (first === undefined || last === undefined || this.rows[first] === this.rows[last]) {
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
          if (this.rows[this.index.get(c.getFirstToken())! - 1] !== this.rows[this.index.get(c.getLastToken())!]) {
            parts.push(...this.findFields(c, depth + 2));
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
    this.addParts(parts, first, last + (node.get() instanceof Expressions.SQLSetOpGroup ? 0 : 1));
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
      this.addSections(list);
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
    }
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
    const hasLongKey = keys !== undefined && this.joined.has(keys.first) === false;
    if (this.rows[this.start] === this.rows[end - 1] && hasLongKey === false) {
      return;
    }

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
          this.expected[first].join = {blanks: 1, type: Join.KeepComment};
        } else if (type instanceof Expressions.ComponentCompare) {
          parts.push({first: c.getFirstToken(), steps: 2});
        } else {
          parts.push(...this.findComponents(c.getChildren() as readonly Node[], 2));
        }
      } else {
        this.expected[first].join = {blanks: 1, type: Join.KeepComment};
      }
      if (isClause) {
        clause = isTarget ? "target" : words[i];
      }

      if (type instanceof Expressions.LoopGroupBy) {
        for (const word of c.getChildren().slice(1)) {
          if (word instanceof TokenNode && /^(ASCENDING|DESCENDING|AS|TEXT|WITHOUT|MEMBERS)$/i.test(word.getFirstToken().getStr())) {
            this.expected[this.index.get(word.getFirstToken())!].join = {blanks: 1, type: Join.KeepComment};
          }
        }
        const target = c.getChildren().find(n => n.get() instanceof Expressions.LoopGroupByTarget && n.getChildren().length > 0);
        if (target) {
          parts.push({first: target.getFirstToken(), steps: 1});
        }
      }
    });
    this.addParts(parts, this.start, end);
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

  private addSections(list: readonly Node[]) {
    const sections = this.findSections(list);
    if (sections === undefined) {
      return;
    }
    const first = this.index.get(sections.parts[0].first)!;
    if (this.expected[first].line || this.joined.has(first)) {
      return; // it is in a bracket, which is done, or on one line
    }
    this.addParts(sections.parts, this.start, sections.end + 1);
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
