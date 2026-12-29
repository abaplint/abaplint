import {AbstractToken} from "../1_lexer/tokens/abstract_token";
import {Identifier} from "../4_file_information/_identifier";
import {AbstractType} from "./basic/_abstract_type";

export const enum IdentifierMeta {
  MethodImporting = "importing",
  MethodExporting = "exporting",
  MethodChanging = "changing",
  MethodReturning = "returning",
  FunctionModuleImporting = "function_module_importing",
  FunctionModuleExporting = "function_module_exporting",
  FunctionModuleChanging = "function_module_changing",
  FunctionModuleTables = "function_module_tables",
  EventParameter = "event_parameter",
  FormParameter = "form_parameter",
  FormParameterStructure = "form_parameter_structure",
  ReadOnly = "read_only",
  /** a class or interface attribute declared with the addition READ-ONLY, it can be changed only inside its class */
  AttributeReadOnly = "attribute_read_only",
  Tables = "tables",
  Abstract = "abstract",
  PassByValue = "pass_by_value",
  InlineDefinition = "inline",
  BuiltIn = "built-in",
  DDIC = "ddic",
  Static = "static",
  Enum = "enum",
  SelectionScreenTab = "selection_screen_tab",
  /** a selection table declared with SELECT-OPTIONS for a data object, not for a dynamic name */
  SelectOption = "select_option",
  /** a field symbol typed c, n, x or p without a length, the length is taken from what it points to */
  GenericLength = "generic_length",
// todo, MethodPreferred
// todo, Optional
}

export class TypedIdentifier extends Identifier {
  private readonly type: AbstractType;
  private readonly meta: readonly IdentifierMeta[];
  private readonly value: string | {[index: string]: string} | undefined;
  public [Symbol.for("debug.description")](){
    return `${this.constructor.name} ${this.getName()}:${this.getType().constructor.name}`;
  }
  public static from(id: Identifier, type: TypedIdentifier | AbstractType, meta?: readonly IdentifierMeta[]): TypedIdentifier {
    return new TypedIdentifier(id.getToken(), id.getFilename(), type, meta);
  }

  public constructor(token: AbstractToken, filename: string, type: TypedIdentifier | AbstractType,
                     meta?: readonly IdentifierMeta[], value?: string | {[index: string]: string}) {
    super(token, filename);

    if (type instanceof TypedIdentifier) {
      this.type = type.getType();
    } else {
      this.type = type;
    }

    this.value = value;
    this.meta = [];
    if (meta) {
      this.meta = meta;
    }
  }

  public toText(): string {
    return "Identifier: ```" + this.getName() + "```";
  }

  public getType(): AbstractType {
    return this.type;
  }

  public getMeta(): readonly IdentifierMeta[] {
    return this.meta;
  }

  public getValue() {
    return this.value;
  }

}
