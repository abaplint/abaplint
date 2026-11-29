import * as Statements from "../abap/2_statements/statements";
import {IStatement} from "../abap/2_statements/statements/_statement";
import {StatementNode} from "../abap/nodes";

// Blocks in the flat list of statements of a file. Unlike the structure tree, the list is also there when the
// file has structure errors or macros, so rules working on it keep reporting for such files

/** METHOD, FORM, FUNCTION or MODULE */
export function startsProcedure(statement: StatementNode): boolean {
  const s = statement.get();
  return s instanceof Statements.MethodImplementation
    || s instanceof Statements.Form
    || s instanceof Statements.FunctionModule
    || s instanceof Statements.Module;
}

/** ENDMETHOD, ENDFORM, ENDFUNCTION or ENDMODULE */
export function endsProcedure(statement: StatementNode): boolean {
  const s = statement.get();
  return s instanceof Statements.EndMethod
    || s instanceof Statements.EndForm
    || s instanceof Statements.EndFunction
    || s instanceof Statements.EndModule;
}

export function isProcedureBoundary(statement: StatementNode): boolean {
  return startsProcedure(statement) || endsProcedure(statement);
}

/** LOOP, DO, WHILE or SELECT loop */
export function startsLoop(statement: StatementNode): boolean {
  const s = statement.get();
  return s instanceof Statements.Loop
    || s instanceof Statements.Do
    || s instanceof Statements.While
    || s instanceof Statements.SelectLoop;
}

/** ENDLOOP, ENDDO, ENDWHILE or ENDSELECT */
export function endsLoop(statement: StatementNode): boolean {
  const s = statement.get();
  return s instanceof Statements.EndLoop
    || s instanceof Statements.EndDo
    || s instanceof Statements.EndWhile
    || s instanceof Statements.EndSelect;
}

/** index of the statement starting the procedure around the index, undefined outside of a procedure */
export function procedureStart(index: number, statements: readonly StatementNode[]): number | undefined {
  for (let i = index - 1; i >= 0; i--) {
    if (startsProcedure(statements[i])) {
      return i;
    } else if (endsProcedure(statements[i])) {
      return undefined;
    }
  }
  return undefined;
}

/** index of the statement ending the procedure around the index, the number of statements if there is none */
export function procedureEnd(index: number, statements: readonly StatementNode[]): number {
  for (let i = index + 1; i < statements.length; i++) {
    if (endsProcedure(statements[i])) {
      return i;
    }
  }
  return statements.length;
}

/** index of the innermost loop around the statement at the index, in the same procedure */
export function innermostLoop(index: number, statements: readonly StatementNode[]): number | undefined {
  let depth = 0;
  for (let i = index - 1; i >= 0 && isProcedureBoundary(statements[i]) === false; i--) {
    if (endsLoop(statements[i])) {
      depth++;
    } else if (startsLoop(statements[i])) {
      if (depth === 0) {
        return i;
      }
      depth--;
    }
  }
  return undefined;
}

/** index of the close statement for the block opened at the index, blocks opened by one of open in between
 * are nested. Undefined if there is none, or with inProcedure if there is none before the end of the procedure */
export function findClosing(index: number, statements: readonly StatementNode[],
                            open: (new () => IStatement)[], close: new () => IStatement,
                            inProcedure: boolean): number | undefined {
  let depth = 0;
  for (let i = index + 1; i < statements.length; i++) {
    const s = statements[i].get();
    if (inProcedure === true && isProcedureBoundary(statements[i])) {
      return undefined;
    } else if (open.some(o => s instanceof o)) {
      depth++;
    } else if (s instanceof close) {
      if (depth === 0) {
        return i;
      }
      depth--;
    }
  }
  return undefined;
}
