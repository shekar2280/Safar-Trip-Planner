from google import genai
from app.config import settings
import httpx
import asyncio

async def call_gemini_with_resilience(prompt: str) -> str:
    client = genai.Client(api_key=settings.google_generative_ai_api_key)
    try:
        response = await client.aio.models.generate_content(
            model='gemini-3.5-flash-lite',
            contents=prompt,
        )
        return response.text
    except Exception:
        try:
            response = await client.aio.models.generate_content(
                model='gemini-2.5-flash',
                contents=prompt,
            )
            return response.text
        except Exception:
            response = await client.aio.models.generate_content(
                model='gemini-1.5-flash',
                contents=prompt,
            )
            return response.text

async def get_pexels_image(query: str) -> str:
    if not settings.pexels_api_key:
        return "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=600&q=80"
    try:
        headers = {"Authorization": settings.pexels_api_key}
        async with httpx.AsyncClient() as http_client:
            res = await http_client.get(
                settings.pexels_url,
                headers=headers,
                params={"query": query, "per_page": 1}
            )
            if res.status_code == 200:
                photos = res.json().get("photos", [])
                if photos:
                    return photos[0].get("src", {}).get("large") or photos[0].get("src", {}).get("original")
    except Exception:
        pass
    return "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=600&q=80"
