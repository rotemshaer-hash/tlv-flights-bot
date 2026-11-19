-- Ligat HaAl and the Premier League now read Sport 1's VOD pages, which list
-- older games than the old section pages and carry no dates, so the channel
-- can't hold them back by age. Mark what is listed now as seen.
INSERT INTO football_channel_posts (channel,url,status) VALUES
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1992787/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1991877/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1991582/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1991565/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1991564/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1991557/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1990669/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/israeli-soccer/ligat-haal/video/1987854/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1992630/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1992484/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1992473/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1991549/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1991363/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1990898/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1985491/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1981142/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1981135/','baseline'),
  ('@rsfootballhighlights','https://sport1.maariv.co.il/world-soccer/premier-league/video/1979980/','baseline')
ON CONFLICT DO NOTHING;
