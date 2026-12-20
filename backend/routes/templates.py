from fastapi import APIRouter

router = APIRouter(prefix="/api/templates", tags=["Templates"])

TEMPLATES = [
    {
        "id": "blank",
        "name": "Blank Website",
        "category": "Starter",
        "description": "Start from a clean canvas.",
        "html": "<!DOCTYPE html><html><head><title>My Website</title></head><body><h1>Welcome</h1></body></html>",
        "css": "body { font-family: Arial, sans-serif; padding: 40px; }",
        "javascript": ""
    },
    {
        "id": "business",
        "name": "Business Landing Page",
        "category": "Business",
        "description": "A simple business homepage.",
        "html": "<!DOCTYPE html><html><head><title>My Business</title></head><body><header><h1>My Business</h1></header><main><h2>Welcome</h2><p>Tell customers about your business.</p><a href='#contact'>Contact us</a></main></body></html>",
        "css": "body { font-family: Arial, sans-serif; margin: 0; padding: 40px; color: #202638; } header { padding: 20px; background: #eef0ff; }",
        "javascript": ""
    },
    {
        "id": "portfolio",
        "name": "Personal Portfolio",
        "category": "Portfolio",
        "description": "Showcase your work and skills.",
        "html": "<!DOCTYPE html><html><head><title>My Portfolio</title></head><body><h1>Your Name</h1><p>Designer, developer and creator.</p><h2>My Work</h2></body></html>",
        "css": "body { font-family: Arial, sans-serif; max-width: 850px; margin: 60px auto; padding: 20px; }",
        "javascript": ""
    }
]

@router.get("")
def list_templates():
    return {"templates": TEMPLATES}

@router.get("/{template_id}")
def get_template(template_id: str):
    from fastapi import HTTPException

    for template in TEMPLATES:
        if template["id"] == template_id:
            return template

    raise HTTPException(404, "Template not found")
