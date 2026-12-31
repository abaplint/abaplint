import {Unknown, Empty, Comment as StatementComment} from "../2_statements/statements/_statement";
import {IStructure} from "./structures/_structure";
import * as Structures from "./structures";
import {Issue} from "../../issue";
import {StructureNode, StatementNode} from "../nodes";
import {Position} from "../../position";
import {IStructureResult} from "./structure_result";
import {IStatementResult} from "../2_statements/statement_result";
import {IFile} from "../../files/_ifile";
import {Severity} from "../../severity";
import {IStructureRunnable} from "./structures/_structure_runnable";
import * as Statements from "../2_statements/statements";
import {IStatement} from "../2_statements/statements/_statement";

export class StructureParser {
  private static readonly singletons: {[index: string]: IStructureRunnable} = {};

  public static run(input: IStatementResult): IStructureResult {
    const structure = this.findStructureForFile(input.file.getFilename());

    const filtered: StatementNode[] = [];
    for (const s of input.statements) {
      const get = s.get();
      if (get instanceof StatementComment || get instanceof Empty || get instanceof Unknown) {
        continue;
      }
      filtered.push(s);
    }

    return this.runFile(structure, input.file, filtered);
  }

//////////////////

  private static findStructureForFile(filename: string): IStructure {
// todo, not sure this is the right place for this logic
    if (filename.endsWith(".clas.abap")) {
      return new Structures.ClassGlobal();
    } else if (filename.endsWith(".intf.abap")) {
      return new Structures.InterfaceGlobal();
    } else if (filename.match(/\.screen\_\d+\.abap$/i)) {
      return new Structures.DynproLogic();
    } else {
// todo, add a special structure for TYPE-POOLS
      return new Structures.Any();
    }
  }

  private static runFile(structure: IStructure, file: IFile, statements: StatementNode[]): {issues: Issue[], node?: StructureNode} {
    const parent = new StructureNode(structure);
    if (this.singletons[structure.constructor.name] === undefined) {
      this.singletons[structure.constructor.name] = structure.getMatcher();
    }
    const result = this.singletons[structure.constructor.name].run(statements, parent);

    if (result.error) {
      const issue = Issue.atPosition(file, new Position(1, 1), result.errorDescription, "structure", Severity.Error);
      return {issues: [issue], node: undefined};
    }
    if (result.unmatched.length > 0) {
      const statement = result.unmatched[0];
      const descr = "Unexpected " + statement.get().constructor.name.toUpperCase();
      const issue = Issue.atPosition(file, statement.getStart(), descr, "structure", Severity.Error);
      return {issues: [issue], node: undefined};
    }

    const misplaced = this.findMisplacedDeclaration(statements, parent);
    if (misplaced !== undefined) {
      const descr = "Unexpected " + misplaced.statement.get().constructor.name.toUpperCase() + " inside " + misplaced.procedure;
      const issue = Issue.atPosition(file, misplaced.statement.getStart(), descr, "structure", Severity.Error);
      return {issues: [issue], node: undefined};
    }

    return {issues: [], node: parent};
  }

  /** declarations of selection screens are global, wherever they are in the control structures, so the structures
   * allow them in any body, but they are only allowed outside of procedures; CHECK SELECT-OPTIONS is for the GET
   * event blocks, it is not allowed in methods */
  private static findMisplacedDeclaration(statements: StatementNode[],
                                          node: StructureNode): {statement: StatementNode, procedure: string} | undefined {
    if (statements.some(s => this.isSelectionDeclaration(s.get()) || s.get() instanceof Statements.CheckSelectOptions) === false) {
      return undefined;
    }
    return this.findMisplacedIn(node, undefined);
  }

  private static findMisplacedIn(node: StructureNode,
                                 procedure: string | undefined): {statement: StatementNode, procedure: string} | undefined {
    for (const child of node.getChildren()) {
      if (child instanceof StatementNode) {
        const statement = child.get();
        if (procedure !== undefined
            && (this.isSelectionDeclaration(statement)
            || (procedure === "METHOD" && statement instanceof Statements.CheckSelectOptions))) {
          return {statement: child, procedure};
        }
      } else if (child instanceof StructureNode) {
        const found = this.findMisplacedIn(child, this.procedureName(child.get()) ?? procedure);
        if (found !== undefined) {
          return found;
        }
      }
    }
    return undefined;
  }

  private static isSelectionDeclaration(statement: IStatement): boolean {
    return statement instanceof Statements.Parameter
      || statement instanceof Statements.SelectOption
      || statement instanceof Statements.SelectionScreen;
  }

  private static procedureName(structure: IStructure): string | undefined {
    if (structure instanceof Structures.Method) {
      return "METHOD";
    } else if (structure instanceof Structures.Form) {
      return "FORM";
    } else if (structure instanceof Structures.FunctionModule) {
      return "FUNCTION";
    } else if (structure instanceof Structures.Module) {
      return "MODULE";
    }
    return undefined;
  }

}