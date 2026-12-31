import * as Expressions from "../abap/2_statements/expressions";
import * as Statements from "../abap/2_statements/statements";
import * as Structures from "../abap/3_structures/structures";
import {Comment, IStatement} from "../abap/2_statements/statements/_statement";
import {IStructure} from "../abap/3_structures/structures/_structure";
import {ExpressionNode, StatementNode, StructureNode, TokenNode} from "../abap/nodes";
import {isLoopStructure} from "../abap/5_syntax/_loop_structures";
import {Procedure} from "./_procedure_analysis";

/** Statements that raise no exception, unless there is a call, a calculation, a cast or a table expression in them */
const HARMLESS: (new () => IStatement)[] = [Comment, Statements.Move, Statements.Clear, Statements.Free, Statements.Data,
  Statements.Type, Statements.Constant, Statements.FieldSymbol, Statements.Unassign, Statements.If, Statements.ElseIf,
  Statements.Else, Statements.EndIf, Statements.Case, Statements.When, Statements.WhenOthers, Statements.EndCase,
  Statements.Check, Statements.Return, Statements.Exit, Statements.Continue, Statements.Try, Statements.EndTry,
  Statements.Do, Statements.EndDo, Statements.While, Statements.EndWhile, Statements.Loop, Statements.EndLoop];

const DECLARATIONS: (new () => IStructure)[] = [Structures.Data, Structures.Types, Structures.Constants,
  Structures.Statics, Structures.TypeEnum, Structures.TypeMesh];

const CONDITIONAL: (new () => IStructure)[] = [Structures.At, Structures.AtFirst, Structures.AtLast, Structures.OnChange];

interface ILoop {
  /** EXIT is reached without an assignment */
  exit: boolean;
  /** CONTINUE, or CHECK, is reached without an assignment */
  next: boolean;
}

/**
 * Finds the first statement where a procedure is left normally, ie. not by an exception, while there is a path to it
 * on which a parameter is not assigned.
 *
 * The code is walked once, in source order. "open" is true if there is a path to the current position without an
 * assignment, and false if there is none, or if the position is not reached. An assignment never opens a path
 * again, so what is known at the start of a loop also holds for all its iterations.
 */
export class UnassignedPaths {
  private readonly procedure: Procedure;
  private readonly name: string;
  private readonly assigning: ReadonlySet<StatementNode>;
  private readonly loops: ILoop[] = [];
  /** one for each TRY around the current position, true if an exception can be raised without an assignment before it */
  private readonly tries: {open: boolean}[] = [];
  private found: StatementNode | undefined = undefined;

  /** assigning: the statements that assign the parameter */
  public constructor(procedure: Procedure, name: string, assigning: ReadonlySet<StatementNode>) {
    this.procedure = procedure;
    this.name = name.toUpperCase();
    this.assigning = assigning;
  }

  /** RETURN, CHECK or EXIT, or the last statement of the procedure, undefined if the parameter is always assigned */
  public find(): StatementNode | undefined {
    const statements = this.procedure.statements;
    const body = this.procedure.structure.findDirectStructure(Structures.Body);
    if (this.walk(body, true)) {
      this.leave(statements[statements.length - 1]);
    }
    return this.found;
  }

////////////////////////////////////////

  private leave(statement: StatementNode) {
    this.found = this.found ?? statement;
  }

  private walk(node: StructureNode | StatementNode | undefined, open: boolean): boolean {
    if (node === undefined) {
      return open;
    } else if (node instanceof StatementNode) {
      return this.statement(node, open);
    }

    const type = node.get();
    if (type instanceof Structures.If) {
      return this.if(node, open);
    } else if (type instanceof Structures.Case || type instanceof Structures.CaseType) {
      return this.case(node, open);
    } else if (type instanceof Structures.Try) {
      return this.try(node, open);
    } else if (isLoopStructure(type)) {
      return this.loop(node, open);
    } else if (DECLARATIONS.some(d => type instanceof d)) {
      return open;
    } else if (CONDITIONAL.some(c => type instanceof c)) {
      return this.sequence(node, open) || open;
    }
    return this.sequence(node, open);
  }

  private sequence(node: StructureNode, open: boolean): boolean {
    for (const child of node.getChildren()) {
      if (child instanceof StructureNode || child instanceof StatementNode) {
        open = this.walk(child, open);
      }
    }
    return open;
  }

  private if(node: StructureNode, open: boolean): boolean {
    let after = false;
    // the condition of each branch is evaluated if the ones before it are false
    const branches = [node, ...node.findDirectStructures(Structures.ElseIf)];
    for (const branch of branches) {
      const condition = branch.getFirstStatement()!;
      open = this.statement(condition, open);
      const supplied = this.isSupplied(condition);
      after = this.walk(branch.findDirectStructure(Structures.Body), open && supplied !== false) || after;
      open = open && supplied !== true;
    }
    return this.walk(node.findDirectStructure(Structures.Else), open) || after;
  }

  private case(node: StructureNode, open: boolean): boolean {
    let after = false;
    let others = false;
    open = this.statement(node.getFirstStatement()!, open);
    for (const when of [...node.findDirectStructures(Structures.When), ...node.findDirectStructures(Structures.WhenType)]) {
      others = others || when.getFirstStatement()?.get() instanceof Statements.WhenOthers;
      after = this.sequence(when, open) || after;
    }
    return after || (open && others === false);
  }

  private try(node: StructureNode, open: boolean): boolean {
    const current = {open: false};
    this.tries.push(current);
    let after = this.walk(node.findDirectStructure(Structures.Body), open);
    this.tries.pop();
    for (const handler of node.findDirectStructures(Structures.Catch)) {
      after = this.sequence(handler, current.open) || after;
    }
    // CLEANUP is only run if the exception leaves the TRY
    return after;
  }

  private loop(node: StructureNode, open: boolean): boolean {
    const start = node.getFirstStatement()!;
    open = this.statement(start, open);

    const current: ILoop = {exit: false, next: false};
    this.loops.push(current);
    let end = open;
    for (const body of node.findDirectStructures(Structures.Body)) {
      end = this.walk(body, end);
    }
    this.loops.pop();

    if (start.get() instanceof Statements.Do) {
      const times = start.findDirectExpression(Expressions.Source);
      if (times === undefined && start.findDirectTokenByText("TIMES") === undefined) {
        return current.exit; // the only way out
      } else if (/^[1-9]\d*$/.test(times?.concatTokens() ?? "")) {
        return end || current.next || current.exit;
      }
    }
    return open; // there might be no iteration
  }

  private statement(node: StatementNode, open: boolean): boolean {
    if (open === false) {
      return false;
    } else if (this.canRaise(node)) {
      this.tries.forEach(t => t.open = true);
    }
    if (this.assigning.has(node)) {
      return false;
    }

    const type = node.get();
    const loop = this.loops[this.loops.length - 1];
    if (type instanceof Statements.Return) {
      this.leave(node);
      return false;
    } else if (type instanceof Statements.Exit) {
      if (loop === undefined) {
        this.leave(node);
      } else {
        loop.exit = true;
      }
      return false;
    } else if (type instanceof Statements.Continue) {
      if (loop !== undefined) {
        loop.next = true;
      }
      return false;
    } else if (type instanceof Statements.Check) {
      const supplied = this.isSupplied(node);
      if (supplied !== true) {
        if (loop === undefined) {
          this.leave(node);
        } else {
          loop.next = true;
        }
      }
      return supplied !== false;
    }
    return this.terminates(node) === false;
  }

  /** the statement after it is not run, and the caller does not get the parameters */
  private terminates(node: StatementNode): boolean {
    const type = node.get();
    if (type instanceof Statements.Raise
        || type instanceof Statements.Retry
        || type instanceof Statements.Resume
        || type instanceof Statements.Stop
        || type instanceof Statements.Reject) {
      return true;
    } else if (type instanceof Statements.Submit) {
      return node.findFirstExpression(Expressions.AndReturn) === undefined;
    } else if (type instanceof Statements.Leave) {
      return node.concatTokens().toUpperCase().includes("LIST-PROCESSING") === false;
    } else if (type instanceof Statements.Assert) {
      // two different literals, ASSERT 1 = 2, or ASSERT 1 = 'todo'
      const condition = node.findDirectExpression(Expressions.Cond)?.concatTokens() ?? "";
      const literals = condition.match(/^(\d+) (?:=|EQ) (?:(\d+)|['`]([a-z][^'`]*)['`])$/i);
      return literals !== null
        && (literals[2] === undefined || parseInt(literals[1], 10) !== parseInt(literals[2], 10));
    } else if (type instanceof Statements.Message) {
      return this.endsProcessing(node);
    }
    return false;
  }

  /** MESSAGE with RAISING, or of type E, A or X */
  private endsProcessing(node: StatementNode): boolean {
    if (node.findDirectTokenByText("INTO") !== undefined) {
      return false;
    } else if (node.findDirectTokenByText("RAISING") !== undefined) {
      return true;
    }
    const tokens = node.getTokens().map(t => t.getStr().toUpperCase());
    const type = tokens.indexOf("TYPE");
    return type >= 0 ? /^['`][EAX]['`]$/.test(tokens[type + 1]) : /^[EAX]\d{3}$/.test(tokens[1]);
  }

  private canRaise(node: StatementNode): boolean {
    const type = node.get();
    return HARMLESS.some(h => type instanceof h) === false
      || node.findDirectTokenByText("?=") !== undefined
      || node.findFirstExpression(Expressions.ArithOperator) !== undefined
      || node.findFirstExpression(Expressions.TableExpression) !== undefined
      || node.findFirstExpression(Expressions.NewObject) !== undefined
      || node.findFirstExpression(Expressions.Cast) !== undefined
      || node.findAllExpressionsRecursive(Expressions.MethodCall).some(c => this.procedure.isBuiltinCall(c) === false);
  }

  /** true if the condition is "parameter IS SUPPLIED", false for "IS NOT SUPPLIED", undefined for all others.
   * A parameter that is not supplied does not have to be assigned */
  private isSupplied(node: StatementNode): boolean | undefined {
    const conditions = node.findDirectExpression(Expressions.Cond)?.getChildren() ?? [];
    const compare = conditions[0];
    if (conditions.length !== 1 || !(compare instanceof ExpressionNode) || !(compare.get() instanceof Expressions.Compare)
        || compare.findDirectExpression(Expressions.Source)?.concatTokens().replace(/^!/, "").toUpperCase() !== this.name) {
      return undefined;
    }
    const keywords = compare.getChildren().filter(c => c instanceof TokenNode).map(c => c.concatTokens().toUpperCase());
    if (keywords.includes("SUPPLIED") === false && keywords.includes("REQUESTED") === false) {
      return undefined;
    }
    return keywords.filter(k => k === "NOT").length % 2 === 0;
  }

}
