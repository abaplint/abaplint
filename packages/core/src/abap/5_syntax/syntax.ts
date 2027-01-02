import * as Statements from "../2_statements/statements";
import * as Structures from "../3_structures/structures";
import {Issue} from "../../issue";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {StatementNode, StructureNode} from "../nodes";
import {IRegistryLookup} from "../../_iregistry";
import {ABAPObject} from "../../objects/_abap_object";
import {CurrentScope} from "./_current_scope";
import {ScopeType} from "./_scope_type";
import {ObjectOriented} from "./_object_oriented";
import {Procedural} from "./_procedural";
import {FunctionGroup, Program, TypePool} from "../../objects";
import {MAX_POSITION_VALUE, Position} from "../../position";
import {Data as DataStructure} from "./structures/data";
import {TypeEnum} from "./structures/type_enum";
import {TypeMesh} from "./structures/type_mesh";
import {Types} from "./structures/types";
import {Statics} from "./structures/statics";
import {Constants} from "./structures/constants";
import {Cleanup} from "./structures/cleanup";
import {Case as CaseStructure} from "./structures/case";
import {Try} from "./structures/try";
import {LoopGroupBy} from "./expressions/loop_group_by";
import {ClassDefinition} from "../types/class_definition";
import {InterfaceDefinition} from "../types/interface_definition";
import {ISyntaxResult} from "./_spaghetti_scope";

import {DeleteMemory} from "./statements/delete_memory";
import {Perform} from "./statements/perform";
import {Type} from "./statements/type";
import {Constant} from "./statements/constant";
import {Static} from "./statements/static";
import {Search} from "./statements/search";
import {Translate} from "./statements/translate";
import {ModifyInternal} from "./statements/modify_internal";
import {Data as DataStatement} from "./statements/data";
import {Parameter} from "./statements/parameter";
import {FieldSymbol} from "./statements/fieldsymbol";
import {Tables} from "./statements/tables";
import {Nodes} from "./statements/nodes";
import {SelectOption} from "./statements/selectoption";
import {InterfaceDeferred} from "./statements/interface_deferred";
import {ClassDeferred} from "./statements/class_deferred";
import {Call} from "./statements/call";
import {ClassImplementation} from "./statements/class_implementation";
import {MethodImplementation} from "./statements/method_implementation";
import {Move} from "./statements/move";
import {MoveBoolean} from "./statements/move_boolean";
import {Compute} from "./statements/compute";
import {MoveCorresponding} from "./statements/move_corresponding";
import {Catch} from "./statements/catch";
import {Cleanup as CleanupStatement} from "./statements/cleanup";
import {Loop} from "./statements/loop";
import {ReadTable} from "./statements/read_table";
import {Select} from "./statements/select";
import {InsertInternal} from "./statements/insert_internal";
import {Split} from "./statements/split";
import {Assign} from "./statements/assign";
import {Convert} from "./statements/convert";
import {Describe} from "./statements/describe";
import {ReadTextpool} from "./statements/read_textpool";
import {Find} from "./statements/find";
import {Message} from "./statements/message";
import {GetTime} from "./statements/get_time";
import {GetParameter} from "./statements/get_parameter";
import {WhenType} from "./statements/when_type";
import {If} from "./statements/if";
import {ElseIf} from "./statements/else_if";
import {Append} from "./statements/append";
import {SelectionScreen} from "./statements/selection_screen";
import {AtSelectionScreen} from "./statements/at_selection_screen";
import {Ranges} from "./statements/ranges";
import {Write} from "./statements/write";
import {Case} from "./statements/case";
import {CaseType} from "./statements/case_type";
import {CreateObject} from "./statements/create_object";
import {Do} from "./statements/do";
import {Concatenate} from "./statements/concatenate";
import {CallFunction} from "./statements/call_function";
import {Clear} from "./statements/clear";
import {Refresh} from "./statements/refresh";
import {Return} from "./statements/return";
import {Retry} from "./statements/retry";
import {Hide} from "./statements/hide";
import {Free} from "./statements/free";
import {Replace} from "./statements/replace";
import {GetBit} from "./statements/get_bit";
import {Raise} from "./statements/raise";
import {DeleteInternal} from "./statements/delete_internal";
import {Receive} from "./statements/receive";
import {When} from "./statements/when";
import {CreateData} from "./statements/create_data";
import {CallTransformation} from "./statements/call_transformation";
import {GetLocale} from "./statements/get_locale";
import {SetLocale} from "./statements/set_locale";
import {SetCountry} from "./statements/set_country";
import {ConvertText} from "./statements/convert_text";
import {Sort} from "./statements/sort";
import {ReadReport} from "./statements/read_report";
import {AuthorityCheck} from "./statements/authority_check";
import {InsertReport} from "./statements/insert_report";
import {GetReference} from "./statements/get_reference";
import {GetPFStatus} from "./statements/get_pf_status";
import {InsertDatabase} from "./statements/insert_database";
import {DeleteDatabase} from "./statements/delete_database";
import {ImportDynpro} from "./statements/import_dynpro";
import {OpenCursor} from "./statements/open_cursor";
import {FetchNextCursor} from "./statements/fetch_next_cursor";
import {CloseCursor} from "./statements/close_cursor";
import {SyntaxCheck} from "./statements/syntax_check";
import {Import} from "./statements/import";
import {Export} from "./statements/export";
import {Scan} from "./statements/scan";
import {Submit} from "./statements/submit";
import {OpenDataset} from "./statements/open_dataset";
import {CloseDataset} from "./statements/close_dataset";
import {GetRunTime} from "./statements/get_run_time";
import {UpdateDatabase} from "./statements/update_database";
import {Add} from "./statements/add";
import {EditorCall} from "./statements/editor_call";
import {Subtract} from "./statements/subtract";
import {AddCorresponding} from "./statements/add_corresponding";
import {SubtractCorresponding} from "./statements/subtract_corresponding";
import {Multiply} from "./statements/multiply";
import {Divide} from "./statements/divide";
import {Condense} from "./statements/condense";
import {Overlay} from "./statements/overlay";
import {Controls} from "./statements/controls";
import {While} from "./statements/while";
import {SelectLoop} from "./statements/select_loop";
import {Check} from "./statements/check";
import {Continue} from "./statements/continue";
import {isLoopStructure} from "./_loop_structures";
import {LogPoint} from "./statements/log_point";
import {Severity} from "../../severity";
import {RaiseEvent} from "./statements/raise_event";
import {Form} from "./statements/form";
import {ABAPFile} from "../abap_file";
import {Assert} from "./statements/assert";
import {SetParameter} from "./statements/set_parameter";
import {ClassLocalFriends} from "./statements/class_local_friends";
import {GetBadi} from "./statements/get_badi";
import {With} from "./statements/with";
import {WithLoop} from "./statements/with_loop";
import {SystemCall} from "./statements/system_call";
import {Collect} from "./statements/collect";
import {Transfer} from "./statements/transfer";
import {ModifyDatabase} from "./statements/modify_database";
import {TruncateDataset} from "./statements/truncate_dataset";
import {CallBadi} from "./statements/call_badi";
import {CallKernel} from "./statements/call_kernel";
import {Pack} from "./statements/pack";
import {Unpack} from "./statements/unpack";
import {Format} from "./statements/format";
import {SetPFStatus} from "./statements/set_pf_status";
import {SetTitlebar} from "./statements/set_titlebar";
import {StatementSyntax} from "./_statement_syntax";
import {CallTransaction} from "./statements/call_transaction";
import {SetHandler} from "./statements/set_handler";
import {Wait} from "./statements/wait";
import {DeleteReport} from "./statements/delete_report";
import {Shift} from "./statements/shift";
import {SetBit} from "./statements/set_bit";
import {ModifyScreen} from "./statements/modify_screen";
import {DeleteCluster} from "./statements/delete_cluster";
import {Unassign} from "./statements/unassign";
import {InsertTextpool} from "./statements/insert_textpool";
import {GetCursor} from "./statements/get_cursor";
import {LoopAtScreen} from "./statements/loop_at_screen";
import {InsertFieldGroup} from "./statements/insert_field_group";
import {ReadEntities} from "./statements/read_entities";
import {ModifyEntities} from "./statements/modify_entities";
import {CommitEntities} from "./statements/commit_entities";
import {ConvertKey} from "./statements/convert_key";
import {GetPermissions} from "./statements/get_permissions";
import {ReadDataset} from "./statements/read_dataset";
import {GetDataset} from "./statements/get_dataset";
import {DeleteDataset} from "./statements/delete_dataset";
import {SetDataset} from "./statements/set_dataset";
import {CheckSyntaxKey, SyntaxInput} from "./_syntax_input";
import {AssertError} from "./assert_error";
import {FieldGroup} from "./statements/field_group";
import {MergeDatabase} from "./statements/merge_database";
import {Position as PositionStatement} from "./statements/position";
import {Uline} from "./statements/uline";
import {AssignLocalCopy} from "./statements/assign_local_copy";
import {At} from "./statements/at";
import {Break} from "./statements/break";
import {CallDatabase} from "./statements/call_database";
import {CallDialog} from "./statements/call_dialog";
import {CallOLE} from "./statements/call_ole";
import {CallScreen} from "./statements/call_screen";
import {CallSelectionScreen} from "./statements/call_selection_screen";
import {CatchSystemExceptions} from "./statements/catch_system_exceptions";
import {Commit} from "./statements/commit";
import {Communication} from "./statements/communication";
import {CreateOLE} from "./statements/create_ole";
import {DeleteDynpro} from "./statements/delete_dynpro";
import {DeleteTextpool} from "./statements/delete_textpool";
import {Demand} from "./statements/demand";
import {ExportDynpro} from "./statements/export_dynpro";
import {FreeMemory} from "./statements/free_memory";
import {FreeObject} from "./statements/free_object";
import {GenerateDynpro} from "./statements/generate_dynpro";
import {GenerateReport} from "./statements/generate_report";
import {GenerateSubroutine} from "./statements/generate_subroutine";
import {GetProperty} from "./statements/get_property";
import {ImportNametab} from "./statements/import_nametab";
import {Leave} from "./statements/leave";
import {LoadReport} from "./statements/load_report";
import {Local} from "./statements/local";
import {ModifyLine} from "./statements/modify_line";
import {NewPage} from "./statements/new_page";
import {OnChange} from "./statements/on_change";
import {PrintControl} from "./statements/print_control";
import {Provide} from "./statements/provide";
import {RaiseEntityEvent} from "./statements/raise_entity_event";
import {ReadLine} from "./statements/read_line";
import {RefreshControl} from "./statements/refresh_control";
import {Reject} from "./statements/reject";
import {Reserve} from "./statements/reserve";
import {Rollback} from "./statements/rollback";
import {ScrollList} from "./statements/scroll_list";
import {SetCursor} from "./statements/set_cursor";
import {SetLanguage} from "./statements/set_language";
import {SetLeft} from "./statements/set_left";
import {SetLocks} from "./statements/set_locks";
import {SetMargin} from "./statements/set_margin";
import {SetProperty} from "./statements/set_property";
import {SetScreen} from "./statements/set_screen";
import {SetUserCommand} from "./statements/set_user_command";
import {Skip} from "./statements/skip";
import {SortDataset} from "./statements/sort_dataset";
import {Supply} from "./statements/supply";
import {VerificationMessage} from "./statements/verification_message";
import {Window} from "./statements/window";
import {IStatement} from "../2_statements/statements/_statement";
import {IStructure} from "../3_structures/structures/_structure";
import {SELECTION_EVENTS} from "../../stuff";
import {LoopTableChange} from "./_loop_table_change";
import {SortedKeyWrite} from "./_sorted_key_write";
import {SuperConstructorCall} from "./_super_constructor_call";
import {SpaghettiScope} from "./spaghetti_scope";
import {checkMathFunctions} from "./expressions/_check_math_functions";

// -----------------------------------

const map: {[name: string]: StatementSyntax} = {};
function addToMap(handler: StatementSyntax) {
  if (map[handler.constructor.name] !== undefined) {
    throw new AssertError("syntax.ts duplicate statement syntax handler");
  }
  map[handler.constructor.name] = handler;
}
if (Object.keys(map).length === 0) {
  addToMap(new InterfaceDeferred());
  addToMap(new Perform());
  addToMap(new ClassDeferred());
  addToMap(new Call());
  addToMap(new SetHandler());
  addToMap(new ClassImplementation());
  addToMap(new MethodImplementation());
  addToMap(new Move());
  addToMap(new MoveBoolean());
  addToMap(new Compute());
  addToMap(new GetBadi());
  addToMap(new CallBadi());
  addToMap(new GetCursor());
  addToMap(new Replace());
  addToMap(new TruncateDataset());
  addToMap(new Assert());
  addToMap(new Catch());
  addToMap(new CleanupStatement());
  addToMap(new Loop());
  addToMap(new LoopAtScreen());
  addToMap(new SetPFStatus());
  addToMap(new SetTitlebar());
  addToMap(new Submit());
  addToMap(new InsertTextpool());
  addToMap(new ReadTable());
  addToMap(new SyntaxCheck());
  addToMap(new DeleteReport());
  addToMap(new Import());
  addToMap(new Collect());
  addToMap(new Export());
  addToMap(new Scan());
  addToMap(new Transfer());
  addToMap(new Split());
  addToMap(new CallFunction());
  addToMap(new DeleteInternal());
  addToMap(new DeleteCluster());
  addToMap(new Clear());
  addToMap(new Free());
  addToMap(new Refresh());
  addToMap(new Return());
  addToMap(new Receive());
  addToMap(new GetBit());
  addToMap(new ClassLocalFriends());
  addToMap(new Select());
  addToMap(new ModifyScreen());
  addToMap(new InsertInternal());
  addToMap(new Pack());
  addToMap(new Unpack());
  addToMap(new Assign());
  addToMap(new SetLocale());
  addToMap(new SetCountry());
  addToMap(new ConvertText());
  addToMap(new SetParameter());
  addToMap(new Convert());
  addToMap(new Controls());
  addToMap(new When());
  addToMap(new InsertDatabase());
  addToMap(new DeleteDatabase());
  addToMap(new UpdateDatabase());
  addToMap(new Sort());
  addToMap(new Wait());
  addToMap(new Condense());
  addToMap(new Overlay());
  addToMap(new SetBit());
  addToMap(new OpenDataset());
  addToMap(new CloseDataset());
  addToMap(new ReadReport());
  addToMap(new Do());
  addToMap(new Describe());
  addToMap(new Find());
  addToMap(new Message());
  addToMap(new SystemCall());
  addToMap(new InsertFieldGroup());
  addToMap(new GetTime());
  addToMap(new Unassign());
  addToMap(new CaseType());
  addToMap(new GetParameter());
  addToMap(new Format());
  addToMap(new WhenType());
  addToMap(new If());
  addToMap(new LogPoint());
  addToMap(new While());
  addToMap(new GetPFStatus());
  addToMap(new With());
  addToMap(new WithLoop());
  addToMap(new CallTransformation());
  addToMap(new CallTransaction());
  addToMap(new GetLocale());
  addToMap(new GetReference());
  addToMap(new ElseIf());
  addToMap(new GetRunTime());
  addToMap(new CreateObject());
  addToMap(new ImportDynpro());
  addToMap(new CreateData());
  addToMap(new Case());
  addToMap(new Shift());
  addToMap(new Raise());
  addToMap(new Concatenate());
  addToMap(new Append());
  addToMap(new SelectLoop());
  addToMap(new Write());
  addToMap(new MoveCorresponding());
  addToMap(new AuthorityCheck());
  addToMap(new InsertReport());
  addToMap(new SelectionScreen());
  addToMap(new AtSelectionScreen());
  addToMap(new Ranges());
  addToMap(new Add());
  addToMap(new RaiseEvent());
  addToMap(new Subtract());
  addToMap(new AddCorresponding());
  addToMap(new SubtractCorresponding());
  addToMap(new Multiply());
  addToMap(new Divide());
  addToMap(new Check());
  addToMap(new Continue());
  addToMap(new ModifyDatabase());
  addToMap(new Form());
  addToMap(new SelectOption());
  addToMap(new Tables());
  addToMap(new Nodes());
  addToMap(new Parameter());
  addToMap(new FieldSymbol());
  addToMap(new ReadEntities());
  addToMap(new GetPermissions());
  addToMap(new ReadDataset());
  addToMap(new GetDataset());
  addToMap(new DeleteDataset());
  addToMap(new SetDataset());
  addToMap(new ModifyEntities());
  addToMap(new CommitEntities());
  addToMap(new ConvertKey());
  addToMap(new CallKernel());
  addToMap(new OpenCursor());
  addToMap(new FetchNextCursor());
  addToMap(new CloseCursor());
  addToMap(new Search());
  addToMap(new Translate());
  addToMap(new ModifyInternal());
  addToMap(new ReadTextpool());
  addToMap(new FieldGroup());
  addToMap(new EditorCall());
  addToMap(new DeleteMemory());
  addToMap(new Retry());
  addToMap(new Hide());
  addToMap(new MergeDatabase());
  addToMap(new PositionStatement());
  addToMap(new Uline());
  addToMap(new AssignLocalCopy());
  addToMap(new At());
  addToMap(new Break());
  addToMap(new CallDatabase());
  addToMap(new CallDialog());
  addToMap(new CallOLE());
  addToMap(new CallScreen());
  addToMap(new CallSelectionScreen());
  addToMap(new CatchSystemExceptions());
  addToMap(new Commit());
  addToMap(new Communication());
  addToMap(new CreateOLE());
  addToMap(new DeleteDynpro());
  addToMap(new DeleteTextpool());
  addToMap(new Demand());
  addToMap(new ExportDynpro());
  addToMap(new FreeMemory());
  addToMap(new FreeObject());
  addToMap(new GenerateDynpro());
  addToMap(new GenerateReport());
  addToMap(new GenerateSubroutine());
  addToMap(new GetProperty());
  addToMap(new ImportNametab());
  addToMap(new Leave());
  addToMap(new LoadReport());
  addToMap(new Local());
  addToMap(new ModifyLine());
  addToMap(new NewPage());
  addToMap(new OnChange());
  addToMap(new PrintControl());
  addToMap(new Provide());
  addToMap(new RaiseEntityEvent());
  addToMap(new ReadLine());
  addToMap(new RefreshControl());
  addToMap(new Reject());
  addToMap(new Reserve());
  addToMap(new Rollback());
  addToMap(new ScrollList());
  addToMap(new SetCursor());
  addToMap(new SetLanguage());
  addToMap(new SetLeft());
  addToMap(new SetLocks());
  addToMap(new SetMargin());
  addToMap(new SetProperty());
  addToMap(new SetScreen());
  addToMap(new SetUserCommand());
  addToMap(new Skip());
  addToMap(new SortDataset());
  addToMap(new Supply());
  addToMap(new VerificationMessage());
  addToMap(new Window());
}

// -----------------------------------

export class SyntaxLogic {
  private currentFile: ABAPFile;
  // files the traversal walked into through INCLUDEs, outermost first
  private readonly includeStack: string[] = [];
  /** a file has parser errors, an INCLUDE is not found or the traversal stopped, not all definitions are known */
  private incomplete: boolean = false;
  private issues: Issue[];
  private deferred: (() => void)[];

  private readonly object: ABAPObject;
  private readonly reg: IRegistryLookup;

  private scope: CurrentScope;
  private loopTables: LoopTableChange;
  private loopDepth: number;
  private anyLoopDepth: number;
  private extractLoopDepth: number;
  private inCatch: boolean;
  private currentMethod: StructureNode | undefined;
  private sortedLines: SortedKeyWrite;
  // the operands of the CASE structures around the statement being traversed, innermost last
  private readonly caseOperands: NonNullable<SyntaxInput["caseOperand"]>[] = [];

  private helpers: {
    oooc: ObjectOriented,
    proc: Procedural,
  };

  public constructor(reg: IRegistryLookup, object: ABAPObject) {
    this.reg = reg;
    this.issues = [];
    this.deferred = [];

    this.object = object;
  }

  public run(): ISyntaxResult {
    if (this.object.syntaxResult !== undefined) {
      return this.object.syntaxResult;
    }

    // the scope is built here instead of in the constructor, cached results must stay cheap
    this.scope = CurrentScope.buildDefault(this.reg, this.object);
    this.helpers = {
      oooc: new ObjectOriented(this.scope),
      proc: new Procedural(this.reg, this.scope),
    };

    this.issues = [];
    this.deferred = [];
    this.loopTables = new LoopTableChange();
    this.loopDepth = 0;
    this.anyLoopDepth = 0;
    this.extractLoopDepth = 0;
    this.inCatch = false;
    this.incomplete = false;
    this.sortedLines = new SortedKeyWrite();
    this.reg.getDDICReferences().clear(this.object);
    this.reg.getMSAGReferences().clear(this.object);

    if (this.object instanceof Program && this.object.isInclude()) {
// todo, show some kind of error?
      return {issues: [], spaghetti: this.scope.pop(new Position(MAX_POSITION_VALUE, MAX_POSITION_VALUE))};
    }

    this.traverseObject();

    // the FORM definitions are now all traversed, ie. their parameters are typed
    for (const d of this.deferred) {
      d();
    }
    this.deferred = [];

    this.checkDeferredWithoutDefinition();

    for (;;) {
      const spaghetti = this.scope.pop(new Position(MAX_POSITION_VALUE, MAX_POSITION_VALUE)); // pop built-in scopes
      if (spaghetti.getTop().getIdentifier().stype === ScopeType.BuiltIn) {
        const result: ISyntaxResult = {issues: this.issues, spaghetti};
        this.object.syntaxResult = result;
        return result;
      }
    }

  }

/////////////////////////////

  private traverseObject(): CurrentScope {
    const traversal = this.object.getSequencedFiles();

    if (this.object instanceof Program
        || this.object instanceof FunctionGroup) {

      for (const f of this.object.getSequencedFiles()) {
        // add FORM defintions to the _global object scope
        this.helpers.proc.addAllFormDefinitions(f, this.object);
      }

      const main = this.object.getMainABAPFile();
      if (main !== undefined) {
        let stype = ScopeType.Program;
        if (this.object instanceof FunctionGroup) {
          stype = ScopeType.FunctionGroup;
        }

        this.scope.push(stype, this.object.getName(), new Position(1, 1), main.getFilename());

        if (this.object instanceof FunctionGroup) {
          this.helpers.proc.findFunctionGroupScope(this.object);
        }
      }
    } else if (this.object instanceof TypePool) {
      const main = this.object.getMainABAPFile();
      if (main !== undefined) {
        this.scope.push(ScopeType.TypePool, this.object.getName(), new Position(1, 1), main.getFilename());
      }
    }

    for (const file of traversal) {
      this.currentFile = file;
      const structure = this.currentFile.getStructure();
      if (structure === undefined) {
        this.incomplete = true;
        return this.scope;
      } else {
        this.traverse(structure);
      }
    }

    return this.scope;
  }

  /** a local CLASS DEFINITION DEFERRED needs a CLASS DEFINITION in some include of the program or class pool */
  private checkDeferredWithoutDefinition(): void {
    const type = this.object.getType();
    if ((type !== "CLAS" && type !== "PROG" && type !== "FUGR") || this.incomplete === true) {
      return;
    }

    for (const d of this.scope.listDeferred()) {
      if (d.ooType !== "CLAS" || d.isPublic === true || d.filename === undefined) {
        continue;
      }
      const name = d.token.getStr().toUpperCase();
      if (this.scope.findClassDefinition(name) !== undefined
          // a global class, or a void one outside the errorNamespace, the idiom for a forward reference
          || this.reg.getObject("INTF", name) !== undefined
          || this.reg.inErrorNamespace(name) === false) {
        continue;
      }
      const message = `CLASS ${name} DEFINITION DEFERRED does not have a CLASS ${name} DEFINITION statement`;
      this.issues.push(Issue.atTokenFilename(d.filename, d.token, message, CheckSyntaxKey, Severity.Error));
    }
  }

  private newIssue(token: AbstractToken, message: string): void {
    const issue = Issue.atToken(this.currentFile, token, message, CheckSyntaxKey, Severity.Error);
    this.issues.push(issue);
  }

  private traverse(node: StructureNode | StatementNode): void {
    const isCase = node instanceof StructureNode && node.get() instanceof Structures.Case;
    if (isCase) {
      this.caseOperands.push({});
    }
    const loop = node instanceof StructureNode
      && node.get() instanceof Structures.Loop
      && this.loopTables.push(node, this.scope);
    const isLoop = node instanceof StructureNode && node.get() instanceof Structures.Loop;
    if (isLoop) {
      this.loopDepth++;
    }
    const isAnyLoop = node instanceof StructureNode && isLoopStructure(node.get());
    if (isAnyLoop) {
      this.anyLoopDepth++;
    }
    const isExtractLoop = node instanceof StructureNode && node.get() instanceof Structures.LoopExtract;
    if (isExtractLoop) {
      this.extractLoopDepth++;
    }
    if (node instanceof StructureNode) {
      this.sortedLines.enter(node, this.currentFile.getFilename());
    }
    const wasInCatch = this.inCatch;
    if (node.get() instanceof Structures.Catch) {
      this.inCatch = true;
    } else if (node.get() instanceof Structures.Try || node.get() instanceof Structures.Cleanup) {
      this.inCatch = false;
    }

    for (const child of node.getChildren()) {
      const isStructure = child instanceof StructureNode;
      const isStatement = child instanceof StatementNode;

      try {
        if (isStructure) {
          const gotoNext = this.updateScopeStructure(child as StructureNode);
          if (gotoNext === true) {
            continue;
          }
        } else if (isStatement) {
          this.updateScopeStatement(child as StatementNode);
        }
      } catch (e) {
        this.newIssue(child.getFirstToken(), e.message);
        this.incomplete = true; // the rest of the structure is not traversed
        break;
      }

      // walk into INCLUDEs
      if (isStatement && child.get() instanceof Statements.Include) {
        const file = this.helpers.proc.findInclude(child as StatementNode, this.object);
        if (file === undefined || file.getStructure() === undefined) {
          this.incomplete = true;
        }
        // an INCLUDE that leads back to a file already being walked is not followed again
        const cyclic = file !== undefined && (file.getFilename() === this.currentFile.getFilename()
          || this.includeStack.includes(file.getFilename()));
        if (file !== undefined && file.getStructure() !== undefined && cyclic === false) {
          const old = this.currentFile;
          this.includeStack.push(old.getFilename());
          this.currentFile = file;
          try {
            this.traverse(file.getStructure()!);
          } finally {
            this.currentFile = old;
            this.includeStack.pop();
          }
        }
      }

      // statements only have expressions and tokens as children, nothing to traverse
      if (isStructure) {
        this.traverse(child as StructureNode);
      }
    }

    this.inCatch = wasInCatch;
    if (loop === true) {
      this.loopTables.pop();
    }
    if (isLoop) {
      this.loopDepth--;
    }
    if (isAnyLoop) {
      this.anyLoopDepth--;
    }
    if (isExtractLoop) {
      this.extractLoopDepth--;
    }
    if (node instanceof StructureNode && node.get() instanceof Structures.Loop) {
      const loopStatement = node.findDirectStatement(Statements.Loop);
      if (loopStatement) {
        LoopGroupBy.unbind(loopStatement, this.scope);
      }
    }
    if (node instanceof StructureNode) {
      this.sortedLines.leave(node);
    }
    if (isCase) {
      this.caseOperands.pop();
    }
  }

  /**
   * if this returns true, then the traversal should continue with next child
   */
  private updateScopeStructure(node: StructureNode): boolean {
    const filename = this.currentFile.getFilename();
    const stru = node.get();

    if (this.scope.getType() === ScopeType.SelectionEvent && this.isSelectionEventBoundaryStructure(stru)) {
      this.scope.pop(node.getFirstToken().getStart());
    }

    const input: SyntaxInput = {
      scope: this.scope,
      filename,
      issues: this.issues,
      deferred: this.deferred,
      inAnyLoop: this.anyLoopDepth > 0,
    };

    if (stru instanceof Structures.ClassDefinition) {
      new ClassDefinition(node, input);
      return true;
    } else if (stru instanceof Structures.Interface) {
      new InterfaceDefinition(node, input);
      return true;
    } else if (stru instanceof Structures.Types) {
      this.scope.addType(new Types().runSyntax(node, input));
      return true;
    } else if (stru instanceof Structures.Constants) {
      this.scope.addIdentifier(new Constants().runSyntax(node, input).type);
      return true;
    } else if (stru instanceof Structures.Data) {
      this.scope.addIdentifier(DataStructure.runSyntax(node, input));
      return true;
    } else if (stru instanceof Structures.Statics) {
      this.scope.addIdentifier(new Statics().runSyntax(node, input));
      return true;
    } else if (stru instanceof Structures.TypeMesh) {
      const found = new TypeMesh().runSyntax(node, input);
      if (found) {
        this.scope.addType(found);
      }
      return true;
    } else if (stru instanceof Structures.TypeEnum) {
      const values = new TypeEnum().runSyntax(node, input).values;
      this.scope.addList(values);
      return true;
    } else if (stru instanceof Structures.TestInjection) {
      // todo: skipped for now
      return true;
    } else if (stru instanceof Structures.Cleanup) {
      Cleanup.runSyntax(node, input);
    } else if (stru instanceof Structures.Try) {
      Try.runSyntax(node, input);
    } else if (stru instanceof Structures.Case || stru instanceof Structures.CaseType) {
      CaseStructure.runSyntax(node, input);
    } else if (stru instanceof Structures.Method) {
      this.currentMethod = node;
    }
    return false;
  }

  private updateScopeStatement(node: StatementNode): void {
    const filename = this.currentFile.getFilename();
    const s = node.get();

    this.updateSelectionEventScope(node);

    const input: SyntaxInput = {
      scope: this.scope,
      caseOperand: this.caseOperands[this.caseOperands.length - 1],
      filename,
      issues: this.issues,
      deferred: this.deferred,
      inLoop: this.loopDepth > 0,
      inAnyLoop: this.anyLoopDepth > 0,
      inExtractLoop: this.extractLoopDepth > 0,
      inCatch: this.inCatch,
    };

    checkMathFunctions(node, input);

    // todo, refactor
    if (s instanceof Statements.Type) {
      this.scope.addType(new Type().runSyntax(node, input));
      return;
    } else if (s instanceof Statements.Constant) {
      this.scope.addIdentifier(new Constant().runSyntax(node, input));
      return;
    } else if (s instanceof Statements.Static) {
      this.scope.addIdentifier(new Static().runSyntax(node, input));
      return;
    } else if (s instanceof Statements.Data) {
      this.scope.addIdentifier(new DataStatement().runSyntax(node, input));
      return;
    }

    this.loopTables.check(node, input);
    this.sortedLines.check(node, input);

    const name = s.constructor.name;
    if (map[name]) {
      map[name].runSyntax(node, input);
      this.sortedLines.update(node, input);
      return;
    }

    if (s instanceof Statements.FunctionModule) {
      this.helpers.proc.findFunctionScope(this.object, node, filename);

    } else if (s instanceof Statements.EndForm
        || s instanceof Statements.EndFunction
        || s instanceof Statements.EndClass
        || s instanceof Statements.EndInterface) {
      this.scope.pop(node.getLastToken().getEnd());
    } else if (s instanceof Statements.EndMethod) {
      let popped: SpaghettiScope | undefined = undefined;
      if (this.scope.getType() === ScopeType.Method) {
        popped = this.scope.pop(node.getLastToken().getEnd());
      }
      if (this.scope.getType() === ScopeType.MethodInstance) {
        popped = this.scope.pop(node.getLastToken().getEnd());
      }
      if (this.currentMethod !== undefined && popped !== undefined) {
        SuperConstructorCall.check(this.currentMethod, popped.getTop(), input);
      }
      this.currentMethod = undefined;
    }
  }

  private updateSelectionEventScope(node: StatementNode): void {
    const statement = node.get();

    if (this.scope.getType() === ScopeType.SelectionEvent && this.isSelectionEventBoundary(statement)) {
      this.scope.pop(node.getFirstToken().getStart());
    }

    if (this.opensSelectionEventScope(statement)) {
      this.scope.push(ScopeType.SelectionEvent,
                      statement.constructor.name,
                      node.getFirstToken().getStart(),
                      this.currentFile.getFilename());
    }
  }

  private opensSelectionEventScope(statement: IStatement): boolean {
    return statement instanceof Statements.AtSelectionScreen;
  }

  private isSelectionEventBoundary(statement: IStatement): boolean {
    return SELECTION_EVENTS.some(event => statement instanceof event)
      || statement instanceof Statements.Form
      || statement instanceof Statements.Module
      || statement instanceof Statements.FunctionModule;
  }

  private isSelectionEventBoundaryStructure(structure: IStructure): boolean {
    return structure instanceof Structures.ClassDefinition
      || structure instanceof Structures.ClassImplementation
      || structure instanceof Structures.Interface;
  }

}
