import * as Statements from "../2_statements/statements";
import {IStatement} from "../2_statements/statements/_statement";
import * as Structures from "../3_structures/structures";
import {IStructure} from "../3_structures/structures/_structure";

type StructureType = new () => IStructure;
type StatementType = new () => IStatement;

/** the loop structures, with the statements starting and ending them */
const LOOPS: {structure: StructureType, start: StatementType, end: StatementType}[] = [
  {structure: Structures.Loop, start: Statements.Loop, end: Statements.EndLoop},
  {structure: Structures.LoopAtScreen, start: Statements.LoopAtScreen, end: Statements.EndLoop},
  {structure: Structures.LoopExtract, start: Statements.LoopExtract, end: Statements.EndLoop},
  {structure: Structures.Do, start: Statements.Do, end: Statements.EndDo},
  {structure: Structures.While, start: Statements.While, end: Statements.EndWhile},
  {structure: Structures.Select, start: Statements.SelectLoop, end: Statements.EndSelect},
  {structure: Structures.With, start: Statements.WithLoop, end: Statements.EndWith},
  {structure: Structures.Provide, start: Statements.Provide, end: Statements.EndProvide},
];

// a set of the classes, the check runs for every structure node, none of these classes is subclassed
const LOOP_STRUCTURES = new Set<StructureType>(LOOPS.map(l => l.structure));

/** the structure is a loop, which CONTINUE, and EXIT and CHECK in their loop meaning, refer to */
export function isLoopStructure(structure: IStructure): boolean {
  return LOOP_STRUCTURES.has(structure.constructor as StructureType);
}

/** the statement starts a loop structure, rules use startsLoop in rules/_statement_blocks.ts */
export function isLoopStart(statement: IStatement): boolean {
  return LOOPS.some(l => statement instanceof l.start);
}

/** the statement ends a loop structure, rules use endsLoop in rules/_statement_blocks.ts */
export function isLoopEnd(statement: IStatement): boolean {
  return LOOPS.some(l => statement instanceof l.end);
}
