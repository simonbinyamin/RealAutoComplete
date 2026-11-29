## Real C# auto complete

Real Csharp auto complete will autocomplete your Csharp project with .NET properties and attributes here is a list of the snippets

### Command list

```
ApiController -> [ApiController] }
RouteController -> Route(api/[controller]) }
RouteParam -> Route(GetCompany/{id}) }
Route -> Route(Create) }
Validate -> [ValidateAntiForgeryToken] }
Post -> [HttpPost] }
Fromform -> [FromForm]Company command }
Auth -> [Authorize] }
HttpPut -> HttpPut({id}) }
HttpDelete -> HttpDelete({id}) }
Primary -> [Key]
[DatabaseGenerated(DatabaseGeneratedOption.Identity)]
public int Id { get; set; } }
FromBody -> [FromBody] UserModel user }
LinqAny -> var Exist = (from ur in _context.Users where ur.EmailAddress==user.EmailAddress select ur).Any(); }
LinqFirstOr -> UserModel user = (from u in _context.Users where u.UserName == login.UserName select u).FirstOrDefault(); }


varchar -> [Column(TypeName = VARCHAR)]
           [StringLength(15)]
           public string name { get; set; } }

date -> [Column(TypeName = DATE)]
        public DateTime date { get; set; } }

bit -> [Column(TypeName = BIT)]
       public bool iswork { get; set; } }

numeric -> [Column(TypeName = NUMERIC(182))]
           public decimal num { get; set; } }

decimal -> [Column(TypeName = DECIMAL(54))]
            public decimal num { get; set; } }

time -> [Column(TypeName = TIME(0))]
        public TimeSpan time { get; set; } }


smalldatetime -> [Column(TypeName = SMALLDATETIME)]
                 public DateTime date { get; set; }

nchar ->  [Column(TypeName = NCHAR)]
          public string chr { get; set; }

primaryNoIncrement -> [Key DatabaseGenerated(DatabaseGeneratedOption.None)]
                       public int Id { get; set; }
```

### How to start

Press `F5` in VS Code to open the Extension Development Host. Click the **Real C# Autocomplete** icon in the Activity Bar to open **API Smoke Tests**.

The view discovers ASP.NET controller actions decorated with HTTP method attributes. Choose a project in a multi-root workspace, enter and save its base URL, then expand an endpoint to configure headers, query parameters, and an optional JSON body. Use **Send request** to run it. The base URL and each endpoint's request settings are stored in VS Code workspace state, separately for each workspace folder.

You can also run **Open API Smoke Tests** from the Command Palette (`Ctrl+Shift+P`).


### Real visual studio

Download Real visual studio theme to get a better experience 

### Developer

* `Simon Bonyamin`
* `simon.m.binyamin@gmail.com`
