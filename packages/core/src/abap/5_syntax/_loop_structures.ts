import {IStatement} from "../2_statements/statements/_statement";
import * as Structures from "../3_structures/structures";
import {IStructure} from "../3_structures/structures/_structure";
import {IBeginEndRunnable} from "../3_structures/structures/_structure_runnable";

/** a structure built with beginEnd, the loop structures declare it on their matcher */
type LoopStructureType = new () => {getMatcher(): IBeginEndRunnable};
type StatementType = new () => IStatement;

// sets of the classes, the checks run for every structure node and statement, none of these classes is subclassed

/** the loop structures, which CONTINUE, and EXIT and CHECK in their loop meaning, refer to */
const LOOPS = new Set<LoopStructureType>([
  Structures.Loop,
  Structures.LoopAtScreen,
  Structures.LoopExtract,
  Structures.Do,
  Structures.While,
  Structures.Select,
  Structures.With,
  Structures.Provide,
]);

let statements: {start: Set<StatementType>, end: Set<StatementType>} | undefined;

/** the statements starting and ending the loop structures, from their matchers */
function loopStatements(): {start: Set<StatementType>, end: Set<StatementType>} {
  return statements ??= deriveLoopStatements();
}

function deriveLoopStatements(): {start: Set<StatementType>, end: Set<StatementType>} {
  const start = new Set<StatementType>();
  const end = new Set<StatementType>();
  for (const structure of LOOPS) {
    const found = new structure().getMatcher().getStatements();
    start.add(found.begin);
    end.add(found.end);
  }
  return {start, end};
}

/** the structure is a loop, which CONTINUE, and EXIT and CHECK in their loop meaning, refer to */
export function isLoopStructure(structure: IStructure): boolean {
  return LOOPS.has(structure.constructor as LoopStructureType);
}

/** the statement starts a loop structure, rules use startsLoop in rules/_statement_blocks.ts */
export function isLoopStart(statement: IStatement): boolean {
  return loopStatements().start.has(statement.constructor as StatementType);
}

/** the statement ends a loop structure, rules use endsLoop in rules/_statement_blocks.ts */
export function isLoopEnd(statement: IStatement): boolean {
  return loopStatements().end.has(statement.constructor as StatementType);
}
